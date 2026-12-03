import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSeries, getVolume, newsForSeries, seriesVolumes } from "@/db/queries";
import { AdBanner } from "@/components/AdBanner";
import { VolumeDetailView } from "@/components/VolumeDetailView";
import { getAdSettings } from "@/lib/ads";
import { currentUser } from "@/lib/auth";
import { SHOW_SECONDHAND, SITE_URL } from "@/lib/config";
import { volumeDetail } from "@/lib/detail";
import { marketListingsForSeries } from "@/lib/market";
import { CONDITIONS } from "@/lib/market-shared";
import { mineFor } from "@/lib/mine";
import { autoSummary } from "@/lib/shelf";
import { formatPrice, volumeName } from "@/lib/text";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const v = await getVolume((await params).slug);
  if (!v) return { title: "Bulunamadı" };
  const name = volumeName(v.seriesTitle, v.number, v.label);
  return {
    title: `${name} en ucuz fiyat`,
    alternates: { canonical: `/manga/${v.slug}` },
    openGraph: { title: `${name} en ucuz fiyat` },
    description: v.price === null
      ? `${name} şu anda takip edilen mağazalarda stokta yok.`
      : `${name} en ucuz ${formatPrice(v.price)} ile ${v.store} mağazasında. ${v.storeCount} mağazanın fiyatını karşılaştır.`,
  };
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

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name,
      ...(v.coverUrl && { image: v.coverUrl }),
      ...(v.isbn && { gtin13: v.isbn }),
      brand: { "@type": "Brand", name: v.publisher },
      ...(inStock.length && {
        offers: {
          "@type": "AggregateOffer",
          priceCurrency: "TRY",
          offerCount: inStock.length,
          lowPrice: (inStock[0].price / 100).toFixed(2),
          highPrice: (Math.max(...inStock.map((o) => o.price)) / 100).toFixed(2),
          itemCondition: "https://schema.org/NewCondition",
        },
      }),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Ana sayfa", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: s.title, item: `${SITE_URL}/seri/${s.slug}` },
        { "@type": "ListItem", position: 3, name, item: `${SITE_URL}/manga/${v.slug}` },
      ],
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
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
        <section className="glass mt-10 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold">{s.title} ikinci el ilanları</h2>
              <p className="mt-0.5 text-xs text-muted">
                Üyelerimizden şeffaf ve güvenceli ikinci el {s.title} ciltleri
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/ikinci-el/sat?seri=${s.slug}`} className="btn-primary px-4 py-1.5 text-xs">
                Elinde varsa hemen sat →
              </Link>
              <Link href={`/ikinci-el?q=${encodeURIComponent(s.title)}`} className="glass-pill px-3.5 py-1.5 text-xs font-semibold">
                Tüm ikinci eller
              </Link>
            </div>
          </div>

          {used.length > 0 ? (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {used.map((u) => (
                <li key={u.id}>
                  <Link href={`/ikinci-el/${u.slug}`} prefetch={false} className="glass-card flex h-full flex-col p-4">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="rounded-full bg-bg px-2.5 py-0.5 font-semibold">{CONDITIONS[u.condition]?.short ?? u.condition}</span>
                      <span className="truncate text-muted">{u.city}</span>
                    </div>
                    <p className="mt-2 line-clamp-2 text-sm font-semibold">{u.title}</p>
                    <div className="mt-auto flex items-baseline justify-between pt-2">
                      <p className="font-mono text-base font-bold text-price">{formatPrice(u.price)}</p>
                      <span className="text-[11px] text-muted">{u.sellerName}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-muted">
              Bu seri için henüz ikinci el ilan açılmamış.
            </p>
          )}
        </section>
      )}

      {/* Seri ile İlgili Manga Haberleri */}
      {relatedNews.length > 0 && (
        <section className="mt-10">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-xl font-semibold">{s.title} haberleri</h2>
            <Link href="/haberler" className="text-sm font-medium text-accent2 hover:underline">
              Tüm haberler →
            </Link>
          </div>
          <ul className="grid gap-3 md:grid-cols-3">
            {relatedNews.map((n) => (
              <li key={n.id}>
                <Link href={`/haberler/${n.slug}`} prefetch={false} className="glass-card flex h-full flex-col p-4">
                  <p className="text-xs font-semibold text-accent2">{n.source}</p>
                  <p className="mt-1 line-clamp-2 text-sm font-semibold">{n.title}</p>
                  {n.summary && <p className="mt-1.5 line-clamp-2 text-xs text-muted">{n.summary}</p>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {ads.enabled && ads.adsenseClient && ads.slotCatalog && (
        <div className="mt-10">
          <AdBanner client={ads.adsenseClient} slot={ads.slotCatalog} />
        </div>
      )}
    </>
  );
}
