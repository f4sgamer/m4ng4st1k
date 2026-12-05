import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Cover } from "@/components/Cover";
import { ListingActions } from "@/components/ListingActions";
import { PageBand, PageHero } from "@/components/PageBand";
import { currentUser } from "@/lib/auth";
import { SITE_URL } from "@/lib/config";
import { acceptedOfferForBuyer, getMarketListingBySlug, sellerReviews } from "@/lib/market";
import { CONDITIONS, DELIVERY_MODES, type DeliveryMode } from "@/lib/market-shared";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = await getMarketListingBySlug((await params).slug);
  if (!item) return { title: "İlan bulunamadı" };
  return {
    title: `${item.title} — ${formatPrice(item.price)} | Mangastik İkinci El`,
    description: `${item.title} (${CONDITIONS[item.condition]?.label ?? item.condition}, ${item.city}). ${formatPrice(item.price)} — şeffaf ve güvenceli Mangastik İkinci El Manga Pazarı.`,
    alternates: { canonical: `/ikinci-el/${item.slug}` },
  };
}

export default async function MarketListingDetailPage({ params }: Props) {
  const item = await getMarketListingBySlug((await params).slug);
  if (!item) notFound();

  const [user, reviews] = await Promise.all([currentUser(), sellerReviews(item.sellerId, 5)]);
  const acceptedOfferPrice = user ? await acceptedOfferForBuyer(item.id, user.id) : null;
  const savings = item.retailPrice && item.retailPrice > item.price ? item.retailPrice - item.price : 0;
  const savingsPct = item.retailPrice && savings > 0 ? Math.round((savings / item.retailPrice) * 100) : 0;

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: item.title,
      description: item.description,
      ...(item.photos[0] && { image: `${SITE_URL}${item.photos[0]}` }),
      offers: {
        "@type": "Offer",
        priceCurrency: "TRY",
        price: (item.price / 100).toFixed(2),
        itemCondition: "https://schema.org/UsedCondition",
        availability: item.status === "active" ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
        url: `${SITE_URL}/ikinci-el/${item.slug}`,
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Ana sayfa", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "İkinci El Pazarı", item: `${SITE_URL}/ikinci-el` },
        { "@type": "ListItem", position: 3, name: item.title, item: `${SITE_URL}/ikinci-el/${item.slug}` },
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
          ...(item.seriesSlug && item.seriesTitle
            ? [{ label: item.seriesTitle, href: `/seri/${item.seriesSlug}` }]
            : []),
        ]}
        eyebrow={
          <>
            <span className="mag-badge mag-badge-ink">{CONDITIONS[item.condition]?.label ?? item.condition}</span>
            <span className="mag-badge mag-badge-muted">{DELIVERY_MODES[item.deliveryMode as DeliveryMode]?.label}</span>
            {item.isSet && <span className="mag-badge mag-badge-new">{item.volumeCount} Cilt Set</span>}
          </>
        }
        title={item.title}
        subtitle={`${item.city}${item.district ? ` / ${item.district}` : ""}${item.publisher ? ` · ${item.publisher}` : ""}${item.volumeSpec ? ` · ${item.volumeSpec}` : ""}`}
      />

      <PageBand tone="wh">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_25rem] lg:items-start">
          {/* Sol Sütun: Fotoğraflar & Açıklama */}
          <div className="space-y-5">
            <section className="mag-panel p-4 sm:p-5">
              {item.photos.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {item.photos.map((url, i) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`block overflow-hidden border-[2.5px] border-[var(--mag-border)] bg-bg ${i === 0 && item.photos.length % 2 === 1 ? "sm:col-span-2" : ""}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt={`${item.title} fotoğraf ${i + 1}`} className="max-h-[28rem] w-full object-contain" />
                    </a>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center border-2 border-dashed border-[var(--mag-border)] bg-bg p-8 text-center">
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
                  {item.conditionTags.map((t) => (
                    <span key={t} className="mag-badge mag-badge-ok">✓ {t}</span>
                  ))}
                </div>
              )}

              <div className="whitespace-pre-line text-sm leading-relaxed text-ink">
                {item.description}
              </div>

              {item.seriesSlug && item.seriesTitle && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-2 border-[var(--mag-border)] bg-[var(--mag-yl-bg)] p-4 text-xs text-[var(--mag-yl-ink)]">
                  <div>
                    <p className="font-extrabold">Sıfır fiyatlarla karşılaştır</p>
                    <p className="mt-0.5 opacity-90">
                      {item.retailPrice
                        ? `${item.seriesTitle} şu an mağazalarda en ucuz ${formatPrice(item.retailPrice)}${item.retailStore ? ` (${item.retailStore})` : ""}.`
                        : `${item.seriesTitle} serisinin tüm mağaza fiyatlarını gör.`}
                    </p>
                  </div>
                  <Link
                    href={item.volumeSlug ? `/manga/${item.volumeSlug}` : `/seri/${item.seriesSlug}`}
                    className="btn-primary text-xs"
                  >
                    Sıfır fiyatlara bak →
                  </Link>
                </div>
              )}
            </section>
          </div>

          {/* Sağ Sütun: Fiyat, Satın Al / Teklif Ver, Satıcı Kartı */}
          <div className="space-y-5">
            <section className="mag-panel-hard p-5 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="mag-price text-3xl text-price sm:text-4xl">{formatPrice(item.price)}</p>
                {savingsPct >= 5 && (
                  <span className="mag-badge mag-badge-drop">
                    Sıfırından {formatPrice(savings)} (-%{savingsPct}) ucuz
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-xs text-muted">
                Satıcı komisyonu yalnızca %5 (elden %0) · Alıcı güvencesi iade halinde %100 geri ödenir.
              </p>

              <div className="mt-5">
                <ListingActions
                  listingId={item.id}
                  slug={item.slug}
                  price={item.price}
                  acceptedOfferPrice={acceptedOfferPrice}
                  volumeCount={item.volumeCount}
                  deliveryMode={item.deliveryMode}
                  shippingPayer={item.shippingPayer}
                  status={item.status}
                  isLoggedIn={Boolean(user)}
                  isOwner={user?.id === item.sellerId}
                />
              </div>
            </section>

            {/* Satıcı Güven Kartı */}
            <section className="mag-panel p-5">
              <p className="text-xs font-extrabold tracking-wide text-muted uppercase">Satıcı</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <p className="font-display text-lg">{item.sellerName}</p>
                {item.sellerRating ? (
                  <span className="mag-badge mag-badge-preorder">
                    ★ {item.sellerRating} ({item.sellerReviewCount})
                  </span>
                ) : (
                  <span className="mag-badge mag-badge-muted">Yeni satıcı</span>
                )}
              </div>
              <p className="mt-1 text-xs font-medium text-muted">Konum: {item.city}{item.district ? ` / ${item.district}` : ""}</p>
              {item.sellerHandle && item.sellerShelfPublic && (
                <Link href={`/raf/${item.sellerHandle}`} className="book-a mt-2 inline-block text-xs">
                  Satıcının Mangastik kitaplığını gör (/raf/{item.sellerHandle}) →
                </Link>
              )}

              {reviews.length > 0 && (
                <ul className="mt-4 space-y-2 border-t-2 border-line pt-3 text-xs">
                  {reviews.map((r) => (
                    <li key={r.id} className="border-2 border-line bg-bg p-2.5">
                      <div className="flex justify-between">
                        <span className="font-extrabold">{r.reviewerName}</span>
                        <span className="font-bold text-accent2">{"★".repeat(r.rating)}</span>
                      </div>
                      {r.comment && <p className="mt-1 text-muted">{r.comment}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <Link href="/ikinci-el/komisyonlar" className="glass-card block p-4 text-xs">
              <p className="font-extrabold text-ink">Şeffaf Ücretler ve Alıcı Güvencesi</p>
              <p className="mt-0.5 text-muted">Mangastik ücret hesaplayıcısını ve %100 iade güvencesini incele →</p>
            </Link>
          </div>
        </div>
      </PageBand>
    </>
  );
}
