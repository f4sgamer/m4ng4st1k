import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { listPublishers } from "@/db/queries";
import { Cover } from "@/components/Cover";
import { PageBand, PageHero } from "@/components/PageBand";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMeta({
  title: "Manga Yayınevleri — Türkiye'de Manga Basan Yayınevleri ve Serileri",
  description:
    "Türkiye'de Türkçe manga yayımlayan tüm yayınevleri (Gerekli Şeyler, Marmara Çizgi, Akıl Çelen, Athica ve diğerleri) ve bastıkları seriler. Yayınevini seç, mangalarını ve fiyatlarını gör.",
  ogTitle: "Manga Yayınevleri",
  path: "/yayinevi",
  keywords: ["manga yayınevleri", "türkçe manga yayınevi"],
});

export default async function Publishers() {
  const list = await listPublishers();
  const totalSeries = list.reduce((n, p) => n + p.series, 0);
  const totalVolumes = list.reduce((n, p) => n + p.volumes, 0);

  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Yayınevleri" }]}
        title="Yayınevleri"
        subtitle={`${list.length} yayınevi · ${totalSeries} seri · ${totalVolumes} cilt`}
      />

      <PageBand tone="wh">
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {list.map((p) => (
            <li key={p.slug} className="min-w-0">
              <Link href={`/yayinevi/${p.slug}`} prefetch={false} className="glass-card group block h-full min-w-0 overflow-hidden">
                <div className="pub-shelf" aria-hidden>
                  {(p.covers.length ? p.covers : [null]).map((c, i) => (
                    <div key={i}>
                      <Cover title={p.name} url={c} sizes="80px" small />
                    </div>
                  ))}
                </div>
                <div className="p-4">
                  <h2 className="font-display text-lg group-hover:underline">{p.name}</h2>
                  <p className="mag-sm mt-1">
                    {p.series} seri · {p.volumes} cilt
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </PageBand>
    </>
  );
}
