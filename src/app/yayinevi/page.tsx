import type { Metadata } from "next";
import Link from "next/link";
import { listPublishers } from "@/db/queries";
import { Cover } from "@/components/Cover";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Manga yayınevleri",
  description: "Türkiye'de manga yayımlayan yayınevleri ve bastıkları tüm seriler. Yayınevini seç, mangalarını ve fiyatlarını gör.",
  alternates: { canonical: "/yayinevi" },
};

export default async function Publishers() {
  const list = await listPublishers();
  return (
    <>
      <h1 className="page-title">Yayınevleri</h1>
      <p className="mt-1 mb-8 text-muted">{list.length} yayınevi, {list.reduce((n, p) => n + p.series, 0)} seri</p>
      <ul className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {list.map((p) => (
          <li key={p.slug}>
            <Link href={`/yayinevi/${p.slug}`} prefetch={false} className="group block">
              <div className="pub-shelf" aria-hidden>
                {(p.covers.length ? p.covers : [null]).map((c, i) => <div key={i}><Cover title={p.name} url={c} sizes="80px" small /></div>)}
              </div>
              <div className="board" />
              <h2 className="mt-2.5 text-lg font-semibold group-hover:underline">{p.name}</h2>
              <p className="text-sm text-muted">{p.series} seri, {p.volumes} cilt</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
