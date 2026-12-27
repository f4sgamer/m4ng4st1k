import type { Metadata } from "next";
import Link from "next/link";
import { listGenres } from "@/db/queries";
import { PageBand, PageHero } from "@/components/PageBand";
import { breadcrumbLd, ldJson, pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMeta({
  title: "Manga Türleri — Aksiyon, Korku, Romantik, Fantastik ve Daha Fazlası",
  description:
    "Türüne göre Türkçe manga listeleri: aksiyon, macera, korku, romantik, fantastik, gizem, psikolojik, spor, bilim kurgu ve daha fazlası. En iyi mangaları türüne göre keşfet, en ucuz fiyatlarını karşılaştır.",
  ogTitle: "Manga Türleri",
  path: "/tur",
  keywords: ["manga türleri", "manga kategorileri", "aksiyon manga", "korku manga", "romantik manga", "fantastik manga"],
});

export default async function GenresPage() {
  const genres = await listGenres();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: "Ana sayfa", path: "/" }, { name: "Manga türleri", path: "/tur" }])) }}
      />
      <PageHero
        tone="yl"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Manga türleri" }]}
        title="Manga türleri"
        subtitle="Türüne göre Türkçe manga serileri ve en ucuz fiyatları"
      />
      <PageBand tone="wh">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {genres.map((g) => (
            <li key={g.slug}>
              <Link href={`/tur/${g.slug}`} className="glass-card flex h-full flex-col p-4">
                <span className="text-base font-extrabold">{g.name} mangaları</span>
                <span className="mt-1 text-xs text-muted">{g.series} seri</span>
              </Link>
            </li>
          ))}
        </ul>
      </PageBand>
    </>
  );
}
