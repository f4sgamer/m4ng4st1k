import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Cover } from "@/components/Cover";
import { ListingActions } from "@/components/ListingActions";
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
    <div className="space-y-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <nav aria-label="Konum" className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
        <Link href="/" className="hover:text-accent2">Ana sayfa</Link>
        <span>/</span>
        <Link href="/ikinci-el" className="hover:text-accent2">İkinci El Pazarı</Link>
        {item.seriesSlug && item.seriesTitle && (
          <>
            <span>/</span>
            <Link href={`/seri/${item.seriesSlug}`} className="hover:text-accent2">{item.seriesTitle}</Link>
          </>
        )}
      </nav>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_25rem] lg:items-start">
        {/* Sol Sütun: Fotoğraflar & Açıklama */}
        <div className="space-y-5">
          <section className="glass p-4 sm:p-6">
            {item.photos.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {item.photos.map((url, i) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`block overflow-hidden rounded-2xl border border-line bg-bg ${i === 0 && item.photos.length % 2 === 1 ? "sm:col-span-2" : ""}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={`${item.title} fotoğraf ${i + 1}`} className="max-h-[28rem] w-full object-contain" />
                  </a>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-2xl bg-bg/60 p-8 text-center">
                <div className="w-40 overflow-hidden rounded-xl shadow">
                  <Cover title={item.seriesTitle ?? item.title} url={item.fallbackCover} sizes="180px" />
                </div>
                <p className="mt-3 text-xs text-muted">Satıcı henüz gerçek fotoğraf eklememiş (katalog kapağı gösteriliyor).</p>
              </div>
            )}
          </section>

          <section className="glass p-5 sm:p-6">
            <div className="flex flex-wrap gap-2">
              <span className="glass-pill px-3 py-0.5 text-xs font-bold">{CONDITIONS[item.condition]?.label ?? item.condition}</span>
              <span className="glass-pill px-3 py-0.5 text-xs font-medium">{DELIVERY_MODES[item.deliveryMode as DeliveryMode]?.label}</span>
              {item.isSet && <span className="glass-pill px-3 py-0.5 text-xs font-semibold text-accent2">{item.volumeCount} Cilt Set</span>}
              {item.conditionTags.map((t) => (
                <span key={t} className="rounded-full bg-bg px-3 py-0.5 text-xs text-muted">✓ {t}</span>
              ))}
            </div>

            <h1 className="mt-3 font-display text-2xl leading-snug font-bold sm:text-3xl">{item.title}</h1>
            <p className="mt-1 text-sm text-muted">
              {item.city}{item.district ? ` / ${item.district}` : ""}
              {item.publisher ? ` · ${item.publisher}` : ""}
              {item.volumeSpec ? ` · ${item.volumeSpec}` : ""}
            </p>

            <div className="mt-5 whitespace-pre-line border-t border-line pt-4 text-sm leading-relaxed text-ink">
              {item.description}
            </div>

            {item.seriesSlug && item.seriesTitle && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-bg/60 p-4 text-xs">
                <div>
                  <p className="font-semibold text-ink">Sıfır fiyatlarla karşılaştır</p>
                  <p className="mt-0.5 text-muted">
                    {item.retailPrice
                      ? `${item.seriesTitle} şu an mağazalarda en ucuz ${formatPrice(item.retailPrice)}${item.retailStore ? ` (${item.retailStore})` : ""}.`
                      : `${item.seriesTitle} serisinin tüm mağaza fiyatlarını gör.`}
                  </p>
                </div>
                <Link
                  href={item.volumeSlug ? `/manga/${item.volumeSlug}` : `/seri/${item.seriesSlug}`}
                  className="glass-pill px-4 py-1.5 font-semibold text-accent2"
                >
                  Sıfır fiyatlara bak →
                </Link>
              </div>
            )}
          </section>
        </div>

        {/* Sağ Sütun: Fiyat, Satın Al / Teklif Ver, Satıcı Kartı */}
        <div className="space-y-5">
          <section className="glass-strong p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-mono text-3xl font-bold text-price">{formatPrice(item.price)}</p>
              {savingsPct >= 5 && (
                <span className="rounded-full bg-[#15803d] px-3 py-0.5 text-xs font-bold text-white">
                  Sıfırından {formatPrice(savings)} (-%{savingsPct}) ucuz
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-muted">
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
          <section className="glass p-5">
            <p className="text-xs font-semibold text-muted">Satıcı</p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <p className="font-display text-lg font-bold">{item.sellerName}</p>
              {item.sellerRating ? (
                <span className="glass-pill px-3 py-0.5 text-xs font-bold text-amber-600 dark:text-amber-300">
                  ★ {item.sellerRating} ({item.sellerReviewCount})
                </span>
              ) : (
                <span className="text-xs text-muted">Yeni satıcı</span>
              )}
            </div>
            <p className="mt-1 text-xs text-muted">Konum: {item.city}{item.district ? ` / ${item.district}` : ""}</p>
            {item.sellerHandle && item.sellerShelfPublic && (
              <Link href={`/raf/${item.sellerHandle}`} className="book-a mt-2 inline-block text-xs">
                Satıcının Mangastik kitaplığını gör (/raf/{item.sellerHandle}) →
              </Link>
            )}

            {reviews.length > 0 && (
              <ul className="mt-4 space-y-2 border-t border-line pt-3 text-xs">
                {reviews.map((r) => (
                  <li key={r.id} className="rounded-xl bg-bg/50 p-2.5">
                    <div className="flex justify-between">
                      <span className="font-semibold">{r.reviewerName}</span>
                      <span className="text-amber-500">{"★".repeat(r.rating)}</span>
                    </div>
                    {r.comment && <p className="mt-1 text-muted">{r.comment}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <Link href="/ikinci-el/komisyonlar" className="glass block p-4 text-xs transition hover:border-accent2">
            <p className="font-semibold text-ink">Şeffaf Ücretler ve Alıcı Güvencesi</p>
            <p className="mt-0.5 text-muted">Mangastik ücret hesaplayıcısını ve %100 iade güvencesini incele →</p>
          </Link>
        </div>
      </div>
    </div>
  );
}
