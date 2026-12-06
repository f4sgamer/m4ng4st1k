import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSeries, getVolume, newsForSeries, seriesVolumes } from "@/db/queries";
import { AdBanner } from "@/components/AdBanner";
import { PageBand } from "@/components/PageBand";
import { VolumeDetailView } from "@/components/VolumeDetailView";
import { getAdSettings } from "@/lib/ads";
import { currentUser } from "@/lib/auth";
import { SHOW_SECONDHAND, SITE_URL } from "@/lib/config";
import { volumeDetail } from "@/lib/detail";
import { marketListingsForSeries } from "@/lib/market";
import { CONDITIONS } from "@/lib/market-shared";
import { mineFor } from "@/lib/mine";
import { autoSummary } from "@/lib/shelf";
import { ldJson, pageMeta } from "@/lib/seo";
import { formatPrice, volumeName } from "@/lib/text";

type Props = { params: Promise<{ slug: string }> };

function shortDayMonth(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    timeZone: "Europe/Istanbul",
  }).format(d);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const v = await getVolume((await params).slug);
  if (!v) return { title: "Bulunamadı" };
  const name = volumeName(v.seriesTitle, v.number, v.label);
  const extra = [v.publisher, v.isbn ? `ISBN ${v.isbn}` : null, v.releaseDate ? `çıkış ${shortDayMonth(v.releaseDate)}` : null].filter(Boolean).join(" · ");
  return pageMeta({
    title: v.price === null ? `${name} Türkçe Manga Fiyatı ve Stok` : `${name} En Ucuz Fiyat (${formatPrice(v.price)})`,
    ogTitle: `${name} en ucuz fiyat`,
    description: v.price === null
      ? `${name} Türkçe manga (${extra}) şu anda takip edilen mağazalarda stokta yok. Stoğa girince haber almak için fiyat alarmı kur, diğer ciltlerin fiyatlarını karşılaştır.`
      : `${name} Türkçe manga en ucuz ${formatPrice(v.price)} ile ${v.store} mağazasında. ${v.storeCount} mağazanın fiyatını, kargo dahil toplamı ve fiyat geçmişini karşılaştır. ${extra}.`,
    path: `/manga/${v.slug}`,
    type: "book",
    keywords: [`${name}`, `${v.seriesTitle} ${v.number}`, `${v.seriesTitle} ${v.number}. cilt`, `${v.seriesTitle} manga fiyat`, ...(v.isbn ? [v.isbn] : [])],
  });
}

export default async function VolumePage({ params }: Props) {
  const v = await getVolume((await params).slug);
  if (!v) notFound();
  const [s, vols, detail] = await Promise.all([getSeries(v.seriesSlug), seriesVolumes(v.seriesSlug), volumeDetail(v)]);
  if (!s) notFound();
  const [user, used, relatedNews, ads] = await Promise.all([
    currentUser(),
    SHOW_SECONDHAND ? marketListingsForSeries(s.id, 6) : Promise.resolve([]),
    newsForSeries(s.id, 3),
    getAdSettings(),
  ]);
  const mine = user && await mineFor(user.id, s.id);
  const inStock = detail.offers.filter((o) => o.inStock);
  const name = volumeName(v.seriesTitle, v.number, v.label);

  const pageUrl = `${SITE_URL}/manga/${v.slug}`;
  const allPrices = detail.offers.map((o) => o.price);
  const offerSet = inStock.length ? inStock : detail.offers;
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": ["Book", "Product"],
      "@id": `${pageUrl}#cilt`,
      name,
      url: pageUrl,
      ...(v.coverUrl && { image: new URL(v.coverUrl, SITE_URL).toString() }),
      ...(v.isbn && { isbn: v.isbn, gtin13: v.isbn, sku: v.isbn }),
      ...(s.author && { author: s.author.split(/\s*[,&]\s*/).filter(Boolean).map((a) => ({ "@type": "Person", name: a })) }),
      brand: { "@type": "Brand", name: v.publisher },
      publisher: { "@type": "Organization", name: v.publisher },
      inLanguage: "tr",
      bookFormat: "https://schema.org/Paperback",
      ...(v.releaseDate && { datePublished: v.releaseDate.slice(0, 10) }),
      ...(s.genres.length > 0 && { genre: s.genres }),
      description: `${name} Türkçe manga. ${s.description ? s.description.slice(0, 300) : `${s.title} serisinin ${v.number}. cildi, ${v.publisher} baskısı.`}`,
      isPartOf: { "@type": "BookSeries", name: s.title, url: `${SITE_URL}/seri/${s.slug}` },
      position: v.number,
      ...(offerSet.length > 0 && {
        offers: {
          "@type": "AggregateOffer",
          priceCurrency: "TRY",
          offerCount: offerSet.length,
          lowPrice: (Math.min(...offerSet.map((o) => o.price)) / 100).toFixed(2),
          highPrice: (Math.max(...(inStock.length ? inStock.map((o) => o.price) : allPrices)) / 100).toFixed(2),
          itemCondition: "https://schema.org/NewCondition",
          availability: inStock.length
            ? "https://schema.org/InStock"
            : v.isPreorder ? "https://schema.org/PreOrder" : "https://schema.org/OutOfStock",
          url: pageUrl,
        },
      }),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Ana sayfa", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "Seriler", item: `${SITE_URL}/manga` },
        { "@type": "ListItem", position: 3, name: s.title, item: `${SITE_URL}/seri/${s.slug}` },
        { "@type": "ListItem", position: 4, name, item: pageUrl },
      ],
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />
      <VolumeDetailView
        key={s.id}
        initial={detail}
        mine={mine}
        series={{
          slug: s.slug,
          title: s.title,
          author: s.author,
          publisher: s.publisher,
          publisherSlug: s.publisherSlug,
          genres: s.genres,
          completed: s.status === "completed",
          jpStatus: s.jpStatus,
          jpVolumes: s.jpVolumes,
          animeNote: s.animeNote,
          animeResumeVolume: s.animeResumeVolume,
          summary: autoSummary({ ...s, shelf: s.shelf ?? "", volumes: vols.length }),
        }}
        volumes={vols.map(({ id, slug, number, label, price, coverUrl }) => ({ id, slug, number, label, price, coverUrl }))}
      />

      {SHOW_SECONDHAND && (
        <PageBand tone="yl" ariaLabel={`${s.title} ikinci el ilanları`}>
          <div className="mag-hd">
            <div>
              <h2>{s.title} ikinci el</h2>
              <p className="mag-sm mt-1">Üyelerimizden şeffaf ve güvenceli ikinci el ciltler</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/ikinci-el/sat?seri=${s.slug}`} className="btn-primary !border-none text-xs">
                Elinde varsa sat →
              </Link>
              <Link href={`/ikinci-el?q=${encodeURIComponent(s.title)}`} className="glass-btn text-xs">
                Tüm ikinci eller
              </Link>
            </div>
          </div>

          {used.length > 0 ? (
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {used.map((u) => (
                <li key={u.id}>
                  <Link href={`/ikinci-el/${u.slug}`} prefetch={false} className="glass-card flex h-full flex-col p-4">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="mag-badge mag-badge-muted">{CONDITIONS[u.condition]?.short ?? u.condition}</span>
                      <span className="truncate font-bold text-muted">{u.city}</span>
                    </div>
                    <p className="mt-2.5 line-clamp-2 text-sm font-extrabold">{u.title}</p>
                    <div className="mt-auto flex items-baseline justify-between pt-3">
                      <p className="mag-price text-xl text-price">{formatPrice(u.price)}</p>
                      <span className="text-xs text-muted">{u.sellerName}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mag-sm font-semibold">Bu seri için henüz ikinci el ilan açılmamış.</p>
          )}
        </PageBand>
      )}

      {/* Seri ile İlgili Manga Haberleri — Ana sayfa yeşil kâğıt şeridiyle 1:1 uyumlu */}
      {relatedNews.length > 0 && (
        <section className="mag-sec mag-gn border-t-[3px] border-[var(--mag-border)]" aria-labelledby="cilt-haberleri">
          <div className="mag-in">
            <div className="mag-hd">
              <h2 id="cilt-haberleri">{s.title} haberleri</h2>
              <Link href="/haberler">Tüm haberler</Link>
            </div>
            <ul className="mag-toc mag-toc-grid mag-nw">
              {relatedNews.map((n) => (
                <li key={n.id}>
                  <Link href={`/haberler/${n.slug}`} prefetch={false}>
                    <span className="mag-sm">
                      <b>{shortDayMonth(n.publishedAt)}</b>
                    </span>
                    <span>
                      <b>{n.title}</b>
                      <span className="mag-sm">{n.source}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {ads.enabled && ads.adsenseClient && ads.slotCatalog && (
        <PageBand tone="wh" className="!py-6">
          <AdBanner client={ads.adsenseClient} slot={ads.slotCatalog} />
        </PageBand>
      )}
    </>
  );
}
