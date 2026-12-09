import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { notFound } from "next/navigation";
import { listPublishers } from "@/db/queries";
import { cachedShelfSeries } from "@/db/cached";
import { SeriesCatalog } from "@/components/SeriesCatalog";
import { SITE_URL } from "@/lib/config";
import { catalogShelves } from "@/lib/shelf";

type Props = { params: Promise<{ slug: string }> };
const find = async (slug: string) => (await listPublishers()).find((p) => p.slug === slug);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await find((await params).slug);
  if (!p) return { title: "Bulunamadı" };
  return pageMeta({
    title: `${p.name} Mangaları — Tüm Seriler ve En Ucuz Fiyatlar`,
    description: `${p.name} yayınevinin Türkçe yayımladığı ${p.series} manga serisi ve ${p.volumes} cilt. ${p.name} yeni çıkan mangaları, tüm ciltleri ve en ucuz fiyatlarını karşılaştır.`,
    path: `/yayinevi/${p.slug}`,
    keywords: [`${p.name} manga`, `${p.name} mangaları`, `${p.name} yeni çıkanlar`],
  });
}

export default async function PublisherPage({ params }: Props) {
  const p = await find((await params).slug);
  if (!p) notFound();
  const list = await cachedShelfSeries(p.slug);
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
      />
    </>
  );
}
