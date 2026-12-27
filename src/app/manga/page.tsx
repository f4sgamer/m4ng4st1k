import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { redirect } from "next/navigation";
import { listGenres } from "@/db/queries";
import { cachedShelfSeries } from "@/db/cached";
import { SeriesCatalog } from "@/components/SeriesCatalog";
import { filterUrl, parseFilters, type Params } from "@/lib/filters";
import { catalogShelves } from "@/lib/shelf";

export const metadata: Metadata = pageMeta({
  title: "Türkçe Manga Serileri Listesi — Tüm Mangalar ve En Ucuz Fiyatları",
  description:
    "Türkiye'de Türkçe yayımlanan tüm manga serilerinin listesi: shonen, seinen, shoujo, korku, romantik ve daha fazlası. Seriyi seç, her cildin en ucuz fiyatını karşılaştır.",
  ogTitle: "Türkçe Manga Serileri",
  path: "/manga",
  keywords: ["türkçe manga listesi", "manga serileri", "türkçe mangalar", "manga fiyatları"],
});

export default async function CatalogPage({ searchParams }: { searchParams: Promise<Params> }) {
  // Eski arama adresleri (/manga?q=...) arama sayfasına taşındı.
  const p = await searchParams;
  const url = filterUrl(parseFilters(p));
  if (url !== "/ara") redirect(url);
  const [list, genres] = await Promise.all([cachedShelfSeries(), listGenres()]);
  // Katalog ızgarası istemci tarafında parça parça çizilir; tüm serilerin taranabilir bağlantısı için A–Z dizini.
  const byLetter = new Map<string, { slug: string; title: string }[]>();
  for (const s of [...list].sort((a, b) => a.title.localeCompare(b.title, "tr"))) {
    const ch = s.title.charAt(0).toLocaleUpperCase("tr");
    const key = /[A-ZÇĞİÖŞÜ]/.test(ch) ? ch : "#";
    byLetter.set(key, [...(byLetter.get(key) ?? []), { slug: s.slug, title: s.title }]);
  }
  return (
    <>
      <SeriesCatalog shelves={catalogShelves(list)} />
      <section className="mag-sec border-t border-[var(--glass-border)]" aria-labelledby="a-z">
        <div className="mag-in">
          <div className="mag-hd">
            <h2 id="a-z">A–Z Türkçe manga listesi</h2>
          </div>
          {genres.length > 0 && (
            <nav aria-label="Manga türleri" className="mb-8 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <Link href="/tur" className="font-bold underline underline-offset-4">Tüm türler</Link>
              {genres.slice(0, 14).map((g) => (
                <Link key={g.slug} href={`/tur/${g.slug}`} className="hover:underline">
                  {g.name}
                </Link>
              ))}
            </nav>
          )}
          <div className="columns-2 gap-6 text-sm sm:columns-3 lg:columns-4">
            {[...byLetter.entries()].map(([letter, items]) => (
              <div key={letter} className="mb-4 break-inside-avoid">
                <h3 className="mb-1 font-display text-lg">{letter}</h3>
                <ul className="space-y-0.5">
                  {items.map((i) => (
                    <li key={i.slug}>
                      <Link href={`/seri/${i.slug}`} prefetch={false} className="hover:underline">
                        {i.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
