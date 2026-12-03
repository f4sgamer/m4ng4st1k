import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { listPublishers, shelfSeries } from "@/db/queries";
import { SeriesCatalog } from "@/components/SeriesCatalog";
import { SITE_URL } from "@/lib/config";
import { buildShelves } from "@/lib/shelf";

type Props = { params: Promise<{ slug: string }> };
const find = async (slug: string) => (await listPublishers()).find((p) => p.slug === slug);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await find((await params).slug);
  if (!p) return { title: "Bulunamadı" };
  return {
    title: `${p.name} mangaları ve fiyatları`,
    description: `${p.name} tarafından yayımlanan ${p.series} manga serisi ve ${p.volumes} cilt. Her cildin en ucuz fiyatını karşılaştır.`,
    alternates: { canonical: `/yayinevi/${p.slug}` },
  };
}

export default async function PublisherPage({ params }: Props) {
  const p = await find((await params).slug);
  if (!p) notFound();
  const list = await shelfSeries(p.slug);
  const shelves = buildShelves(list);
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
      <SeriesCatalog shelves={shelves} title={p.name} intro={`${p.series} seri · ${p.volumes} cilt`}>
        <p className="mb-1.5 text-sm text-muted">
          <Link href="/yayinevi" className="hover:text-accent2">‹ Tüm yayınevleri</Link>
        </p>
      </SeriesCatalog>
    </>
  );
}
