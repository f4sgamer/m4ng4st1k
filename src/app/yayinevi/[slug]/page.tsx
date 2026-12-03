import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { listPublishers, shelfSeries } from "@/db/queries";
import { Bookcase } from "@/components/Bookcase";
import { buildShelves, isPhone } from "@/lib/shelf";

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
  // Türlere bölününce raflar boş kalıyor: yayınevinin bütün serileri alfabetik tek rafta.
  const shelves = buildShelves(list.map((s) => ({ ...s, shelf: "Seriler" })));
  return (
    <Bookcase mobile={isPhone(await headers())} shelves={shelves} title={p.name} intro={`${p.series} seri, ${p.volumes} cilt`}>
      <p className="mb-2 text-sm text-muted"><Link href="/yayinevi" className="hover:text-accent">‹ Tüm yayınevleri</Link></p>
    </Bookcase>
  );
}
