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
      <p className="mt-1 mb-8 text-sm text-muted">{list.length} yayınevi · {list.reduce((n, p) => n + p.series, 0)} seri</p>
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {list.map((p) => (
          <li key={p.slug}>
            <Link href={`/yayinevi/${p.slug}`} prefetch={false} className="glass-card group block overflow-hidden">
              <div className="pub-shelf" aria-hidden>
                {(p.covers.length ? p.covers : [null]).map((c, i) => (
                  <div key={i}><Cover title={p.name} url={c} sizes="80px" small /></div>
                ))}
              </div>
              <div className="p-4">
                <h2 className="font-display text-lg font-semibold group-hover:text-accent2">{p.name}</h2>
                <p className="text-xs text-muted">{p.series} seri · {p.volumes} cilt</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
