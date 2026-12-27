import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { notFound } from "next/navigation";
import { listPublishers, type CuratedSeries } from "@/db/queries";
import { cachedDiscoverCatalog, cachedShelfSeries } from "@/db/cached";
import { SeriesCatalog } from "@/components/SeriesCatalog";
import { SITE_URL } from "@/lib/config";
import { MIN_SERIES, publisherGuide } from "@/lib/index-policy";
import { formatPrice } from "@/lib/text";
import { catalogShelves } from "@/lib/shelf";

type Props = { params: Promise<{ slug: string }> };
const find = async (slug: string) => (await listPublishers()).find((p) => p.slug === slug);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await find((await params).slug);
  if (!p) return { title: "Bulunamadı" };
  const guide = publisherGuide(p.slug);
  const meta = pageMeta({
    title: `${p.name} Mangaları — Tüm Seriler ve En Ucuz Fiyatlar`,
    description: `${p.name} yayınevinin Türkçe yayımladığı ${p.series} manga serisi ve ${p.volumes} cilt. ${p.name} yeni çıkan mangaları, tüm ciltleri ve en ucuz fiyatlarını karşılaştır.`,
    ogTitle: `${p.name} Mangaları`,
    path: `/yayinevi/${p.slug}`,
    keywords: [`${p.name} manga`, `${p.name} mangaları`, `${p.name} yeni çıkanlar`],
    noindex: p.series < MIN_SERIES,
  });
  return guide && p.series >= MIN_SERIES ? { ...meta, alternates: { canonical: `/${guide.slug}` } } : meta;
}

/** Yayınevinin satıştaki kataloğundan hesaplanan kısa tanıtım. */
function publisherFacts(name: string, xs: CuratedSeries[]): string | null {
  if (!xs.length) return null;
  const pop = [...xs].sort((a, b) => b.popularity - a.popularity);
  const vols = xs.reduce((a, s) => a + s.inStockCount, 0);
  const avg = Math.round(xs.reduce((a, s) => a + s.totalCost, 0) / vols);
  const count = new Map<string, number>();
  for (const s of xs) for (const g of s.genres) count.set(g, (count.get(g) ?? 0) + 1);
  const genres = [...count].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g]) => g.toLocaleLowerCase("tr"));
  const done = xs.filter((s) => s.completed);
  const longest = [...xs].sort((a, b) => b.volumes - a.volumes)[0];
  return [
    `${name} mangalarından şu an ${vols} cilt stokta; ciltlerin en ucuz fiyatlarının ortalaması ${formatPrice(avg)}.`,
    genres.length > 0 && `Kataloğunda en çok ${genres.join(", ")} türünde seri var.`,
    xs.length > 1 && `Okurların en çok ilgi gösterdikleri: ${pop.slice(0, 3).map((s) => s.title).join(", ")}.`,
    longest.volumes > 2 && `En uzun serisi ${longest.volumes} ciltle ${longest.title}.`,
    done.length > 0 && `Tamamlanmış serilerinden bazıları: ${done.slice(0, 3).map((s) => s.title).join(", ")}.`,
  ].filter(Boolean).join(" ");
}

export default async function PublisherPage({ params }: Props) {
  const p = await find((await params).slug);
  if (!p) notFound();
  const [list, catalog] = await Promise.all([cachedShelfSeries(p.slug), cachedDiscoverCatalog()]);
  const facts = publisherFacts(p.name, catalog.filter((s) => s.publisher === p.name));
  const shelves = catalogShelves(list);
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Ana sayfa", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Yayınevleri", item: `${SITE_URL}/yayinevi` },
      { "@type": "ListItem", position: 3, name: p.name, item: `${SITE_URL}/yayinevi/${p.slug}` },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb).replace(/</g, "\\u003c") }} />
      <SeriesCatalog
        shelves={shelves}
        title={p.name}
        intro={`${p.series} seri · ${p.volumes} cilt`}
        crumbs={[
          { label: "Ana sayfa", href: "/" },
          { label: "Yayınevleri", href: "/yayinevi" },
          { label: p.name },
        ]}
      >
        {facts && <p className="max-w-3xl text-[15px] leading-relaxed">{facts}</p>}
      </SeriesCatalog>
    </>
  );
}
