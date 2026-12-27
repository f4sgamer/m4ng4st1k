import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Cover } from "@/components/Cover";
import { ListingBuyBox } from "@/components/market/ListingBuyBox";
import { FollowSellerButton, ListingToolbar } from "@/components/market/ListingToolbar";
import { MarketGrid } from "@/components/market/MarketCard";
import { PageBand, PageHero } from "@/components/PageBand";
import { currentUser } from "@/lib/auth";
import { SITE_URL } from "@/lib/config";
import { countListingView, getMarketListingBySlug, listMarketListings, sellerOtherListings } from "@/lib/market";
import { sellerBadges, usedPriceStats } from "@/lib/market-insights";
import { acceptedOfferForBuyer, sellerReviews } from "@/lib/market-orders";
import { CONDITIONS, DELIVERY_MODES, SAFE_MEETUP_TIPS, slugCity, type DeliveryMode } from "@/lib/market-shared";
import { isFavorite } from "@/lib/market-social";
import { rows } from "@/db/client";
import { sql } from "drizzle-orm";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ yeni?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = await getMarketListingBySlug((await params).slug);
  if (!item) return { title: "İlan bulunamadı" };
  const desc = `${item.title} (${CONDITIONS[item.condition]?.label ?? item.condition}, ${item.city}). ${formatPrice(item.price)} — güvenceli Mangastik İkinci El Manga Pazarı.`;
  return {
    title: `${item.title} — ${formatPrice(item.price)} · İkinci El`,
    description: desc,
    alternates: { canonical: `/ikinci-el/${item.slug}` },
    openGraph: { title: `${item.title} — ${formatPrice(item.price)}`, description: desc, type: "website" },
    robots: item.status === "active" && !item.flagged ? undefined : { index: false },
  };
}

export default async function MarketListingDetailPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const item = await getMarketListingBySlug(slug);
  if (!item || (item.flagged && item.status === "active")) notFound();

  const user = await currentUser();
  const isOwner = user?.id === item.sellerId;
  const [reviews, accepted, favorited, others, priceStats, similar, following, mySwap] = await Promise.all([
    sellerReviews(item.sellerId, 5),
    user && !isOwner ? acceptedOfferForBuyer(item.id, user.id) : null,
    user ? isFavorite(user.id, item.id) : false,
    sellerOtherListings(item.sellerId, item.id, 12),
    item.volumeId ? usedPriceStats({ volumeId: item.volumeId }) : null,
    item.seriesId ? listMarketListings({ seriesId: item.seriesId, excludeIds: [item.id], limit: 4, sort: "ucuz" }) : null,
    user && !isOwner ? rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM market_seller_follows WHERE follower_id = ${user.id} AND seller_id = ${item.sellerId}`) : [],
    user && !isOwner && item.swapOk ? rows<{ id: number; title: string }>(sql`SELECT id, title FROM market_listings WHERE seller_id = ${user.id} AND status = 'active' ORDER BY created_at DESC LIMIT 30`) : [],
  ]);
  if (!isOwner) after(() => countListingView(item.id));

  const savings = item.retailPrice && item.retailPrice > item.price ? item.retailPrice - item.price : 0;
  const savingsPct = item.retailPrice && savings > 0 ? Math.round((savings / item.retailPrice) * 100) : 0;
  const badges = sellerBadges({ sales: item.sellerSales, rating: item.sellerRating, reviewCount: item.sellerReviewCount, avgShipHours: null, disputeRate: 0 });
  const [sellerCfg] = await rows<{ bundleMin: number; bundlePct: number }>(sql`
    SELECT coalesce(bundle_min, 0)::int AS "bundleMin", coalesce(bundle_pct, 0)::int AS "bundlePct" FROM market_sellers WHERE user_id = ${item.sellerId}`);

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: item.title,
      description: item.description,
      ...(item.photos.length ? { image: item.photos.map((p) => `${SITE_URL}${p}`) } : item.fallbackCover?.startsWith("/") ? { image: `${SITE_URL}${item.fallbackCover}` } : {}),
      ...(item.publisher && { brand: { "@type": "Brand", name: item.publisher } }),
      ...(item.sellerReviewCount > 0 && item.sellerRating && {
        aggregateRating: { "@type": "AggregateRating", ratingValue: item.sellerRating, reviewCount: item.sellerReviewCount },
      }),
      offers: {
        "@type": "Offer",
        priceCurrency: "TRY",
        price: (item.price / 100).toFixed(2),
        itemCondition: "https://schema.org/UsedCondition",
        availability: item.status === "active" ? "https://schema.org/InStock" : item.status === "sold" ? "https://schema.org/SoldOut" : "https://schema.org/OutOfStock",
        url: `${SITE_URL}/ikinci-el/${item.slug}`,
        seller: { "@type": "Person", name: item.sellerName },
        ...(item.shippingPayer === "satici" && { shippingDetails: { "@type": "OfferShippingDetails", shippingRate: { "@type": "MonetaryAmount", value: 0, currency: "TRY" }, shippingDestination: { "@type": "DefinedRegion", addressCountry: "TR" } } }),
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Ana sayfa", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "İkinci El Pazarı", item: `${SITE_URL}/ikinci-el` },
        ...(item.seriesSlug ? [{ "@type": "ListItem", position: 3, name: `İkinci el ${item.seriesTitle}`, item: `${SITE_URL}/ikinci-el/seri/${item.seriesSlug}` }] : []),
        { "@type": "ListItem", position: item.seriesSlug ? 4 : 3, name: item.title, item: `${SITE_URL}/ikinci-el/${item.slug}` },
      ],
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <PageHero
        tone="yl"
        crumbs={[
          { label: "Ana sayfa", href: "/" },
          { label: "İkinci El Pazarı", href: "/ikinci-el" },
          ...(item.seriesSlug && item.seriesTitle ? [{ label: item.seriesTitle, href: `/ikinci-el/seri/${item.seriesSlug}` }] : []),
        ]}
        eyebrow={
          <>
            <span className="mag-badge mag-badge-ink">{CONDITIONS[item.condition]?.label ?? item.condition}</span>
            <span className="mag-badge mag-badge-muted">{DELIVERY_MODES[item.deliveryMode as DeliveryMode]?.label}</span>
            {item.isSet && <span className="mag-badge mag-badge-new">{item.volumeCount} Cilt Set</span>}
            {item.rare && <span className="mag-badge mag-badge-new">Baskısı tükendi · Nadir</span>}
            {item.swapOk && <span className="mag-badge mag-badge-info">Takasa açık</span>}
          </>
        }
        title={item.title}
        subtitle={`${item.city}${item.district ? ` / ${item.district}` : ""}${item.publisher ? ` · ${item.publisher}` : ""}${item.volumeSpec ? ` · ${item.volumeSpec}` : ""} · ${item.views} görüntülenme`}
      />

      <PageBand tone="wh">
        {isOwner && sp.yeni === "1" && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--glass-border)] bg-[var(--mag-gn-bg)] p-4 text-[var(--mag-gn-ink)]">
            <div>
              <p className="font-display text-lg">İlanın yayında!</p>
              <p className="text-xs font-medium">Daha hızlı satmak ister misin? Öne çıkan ilanlar ortalama çok daha fazla görüntülenir. Ana sayfada yalnızca vitrin ilanları gösterilir.</p>
            </div>
            <Link href={`/ikinci-el/one-cikar/${item.id}`} className="btn-primary text-xs">Öne çıkar</Link>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_25rem] lg:items-start">
          <div className="space-y-5">
            <section className="mag-panel p-4 sm:p-5">
              {item.photos.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {item.photos.map((url, i) => (
                    <a key={url} href={url} target="_blank" rel="noopener noreferrer" className={`block overflow-hidden rounded-2xl border border-[var(--glass-border)] bg-bg ${i === 0 && item.photos.length % 2 === 1 ? "sm:col-span-2" : ""}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt={`${item.title} fotoğraf ${i + 1}`} className="max-h-[28rem] w-full object-contain" loading={i ? "lazy" : "eager"} />
                    </a>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[var(--mag-border)] bg-bg p-8 text-center">
                  <div className="mag-cv w-40">
                    <Cover title={item.seriesTitle ?? item.title} url={item.fallbackCover} fillContainer sizes="180px" />
                  </div>
                  <p className="mt-3 text-xs font-medium text-muted">Satıcı henüz gerçek fotoğraf eklememiş (katalog kapağı gösteriliyor).</p>
                </div>
              )}
            </section>

            <section className="mag-panel p-5 sm:p-6">
              {item.conditionTags.length > 0 && (
                <div className="mb-4 flex flex-wrap gap-1.5">
                  {item.conditionTags.map((t) => <span key={t} className="mag-badge mag-badge-ok">✓ {t}</span>)}
                </div>
              )}
              <div className="text-sm leading-relaxed whitespace-pre-line text-ink">{item.description}</div>
              {item.swapOk && item.swapWants && (
                <p className="mt-4 bg-bg p-3 text-xs"><b>Takas için aradıkları:</b> {item.swapWants}</p>
              )}

              {(item.seriesSlug || priceStats) && (
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {item.seriesSlug && item.seriesTitle && (
                    <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--mag-yl-bg)] p-4 text-xs text-[var(--mag-yl-ink)]">
                      <p className="font-extrabold">Sıfır fiyatlarla karşılaştır</p>
                      <p className="mt-0.5 opacity-90">
                        {item.retailPrice
                          ? `Mağazalarda en ucuz ${formatPrice(item.retailPrice)}${item.retailStore ? ` (${item.retailStore})` : ""}.`
                          : item.rare ? "Bu cilt şu an hiçbir mağazada stokta değil." : `${item.seriesTitle} serisinin tüm mağaza fiyatlarını gör.`}
                      </p>
                      <Link href={item.volumeSlug ? `/manga/${item.volumeSlug}` : `/seri/${item.seriesSlug}`} className="book-a mt-2 inline-block font-bold">Sıfır fiyatlara bak</Link>
                    </div>
                  )}
                  {priceStats && priceStats.sold > 0 && (
                    <div className="rounded-2xl border border-[var(--glass-border)] bg-bg p-4 text-xs">
                      <p className="font-extrabold">İkinci el piyasası (son 6 ay)</p>
                      <p className="mt-0.5 text-muted">{priceStats.sold} satış · ortalama <b className="text-ink">{formatPrice(priceStats.avg ?? 0)}</b> · {formatPrice(priceStats.min ?? 0)}–{formatPrice(priceStats.max ?? 0)}</p>
                    </div>
                  )}
                </div>
              )}
            </section>

            {item.deliveryMode !== "kargo" && (
              <section className="mag-panel p-5 text-xs">
                <p className="font-extrabold">Elden teslimde güvenli buluşma</p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-muted">
                  {SAFE_MEETUP_TIPS.map((t) => <li key={t}>{t}</li>)}
                </ul>
              </section>
            )}
          </div>

          <div className="space-y-5">
            <section className={`mag-panel-hard p-5 sm:p-6 ${item.highlighted ? "outline-[3px] outline-[var(--mag-yellow,#ffd23f)]" : ""}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="mag-price text-3xl text-price sm:text-4xl">{formatPrice(item.price)}</p>
                {item.previousPrice && item.previousPrice > item.price ? (
                  <span className="mag-badge mag-badge-drop">Fiyatı düştü (<s>{formatPrice(item.previousPrice)}</s>)</span>
                ) : savingsPct >= 5 ? (
                  <span className="mag-badge mag-badge-drop">Sıfırından {formatPrice(savings)} (-%{savingsPct}) ucuz</span>
                ) : null}
              </div>
              <p className="mt-1.5 text-xs text-muted">Satıcı komisyonu %5 (elden %0) · Alıcı güvencesi iade halinde %100 geri ödenir.</p>
              <div className="mt-4">
                <ListingToolbar listingId={item.id} title={item.title} isLoggedIn={Boolean(user)} isOwner={isOwner} favorited={favorited} favoriteCount={item.favoriteCount} />
              </div>
              <div className="mt-5">
                <ListingBuyBox
                  listingId={item.id}
                  slug={item.slug}
                  price={item.price}
                  acceptedOffer={accepted}
                  volumeCount={item.volumeCount}
                  deliveryMode={item.deliveryMode}
                  shippingPayer={item.shippingPayer}
                  status={item.status}
                  isLoggedIn={Boolean(user)}
                  isOwner={isOwner}
                  onVacation={item.sellerOnVacation}
                  vacationNote={item.vacationNote}
                  swapOk={item.swapOk}
                  swapWants={item.swapWants}
                  bundle={{
                    min: sellerCfg?.bundleMin ?? 0,
                    pct: sellerCfg?.bundlePct ?? 0,
                    options: others.map((o) => ({ id: o.id, title: o.title, price: o.price, volumeCount: o.volumeCount, deliveryMode: o.deliveryMode, shippingPayer: o.shippingPayer })),
                  }}
                  mySwapListings={mySwap}
                />
              </div>
            </section>

            <section className="mag-panel p-5">
              <p className="text-xs font-extrabold text-muted">Satıcı</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <Link href={`/ikinci-el/satici/${item.sellerKey}`} className="font-display text-lg hover:underline">
                  {item.sellerName}
                </Link>
                {item.sellerRating ? (
                  <span className="mag-badge mag-badge-preorder">★ {item.sellerRating} ({item.sellerReviewCount})</span>
                ) : (
                  <span className="mag-badge mag-badge-muted">Yeni satıcı</span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {item.sellerPro && <span className="mag-badge mag-badge-ink">PRO DÜKKAN</span>}
                {badges.map((b) => <span key={b} className="mag-badge mag-badge-ok">{b}</span>)}
                {item.sellerSales > 0 && <span className="mag-badge mag-badge-muted">{item.sellerSales} satış</span>}
              </div>
              <p className="mt-2 text-xs font-medium text-muted">
                Konum: <Link className="book-a" href={`/ikinci-el/sehir/${slugCity(item.city)}`}>{item.city}</Link>{item.district ? ` / ${item.district}` : ""}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href={`/ikinci-el/satici/${item.sellerKey}`} className="glass-btn text-xs">Dükkanı gör ({others.length + 1} ilan)</Link>
                {!isOwner && <FollowSellerButton sellerId={item.sellerId} following={Boolean(following[0]?.n)} isLoggedIn={Boolean(user)} />}
              </div>
              {reviews.length > 0 && (
                <ul className="mt-4 space-y-2 border-t border-line pt-3 text-xs">
                  {reviews.map((r) => (
                    <li key={r.id} className="rounded-2xl border border-line bg-bg p-2.5">
                      <div className="flex justify-between"><span className="font-extrabold">{r.reviewerName}</span><span className="font-bold text-accent2">{"★".repeat(r.rating)}</span></div>
                      {r.comment && <p className="mt-1 text-muted">{r.comment}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <Link href="/ikinci-el/komisyonlar" className="glass-card block p-4 text-xs">
              <p className="font-extrabold text-ink">Şeffaf ücretler ve alıcı güvencesi</p>
              <p className="mt-0.5 text-muted">Ücret hesaplayıcısını ve %100 iade güvencesini incele</p>
            </Link>
          </div>
        </div>

        {similar && similar.items.length > 0 && (
          <section className="mt-10 space-y-4">
            <h2 className="mag-section-h2">Bu seriden diğer ikinci el ilanlar</h2>
            <MarketGrid items={similar.items} headingLevel="h3" />
          </section>
        )}
      </PageBand>
    </>
  );
}
