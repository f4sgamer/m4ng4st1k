import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { listGenres } from "@/db/queries";
import { cachedShelfSeries } from "@/db/cached";
import { SeriesCatalog } from "@/components/SeriesCatalog";
import { SITE_URL } from "@/lib/config";
import { genreGuide, MIN_SERIES } from "@/lib/index-policy";
import { genreIntro } from "@/lib/genre-copy";
import { breadcrumbLd, ldJson, pageMeta } from "@/lib/seo";
import { catalogShelves } from "@/lib/shelf";

type Props = { params: Promise<{ slug: string }> };
const find = async (slug: string) => (await listGenres()).find((g) => g.slug === slug);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const g = await find((await params).slug);
  if (!g) return { title: "Bulunamadı" };
  const lower = g.name.toLocaleLowerCase("tr");
  // Aynı türün rehber sayfası daha kapsamlı; arama motoruna asıl adres olarak o gösterilir.
  const guide = genreGuide(g.slug);
  const meta = pageMeta({
    title: `En İyi ${g.name} Mangaları — ${g.series} Türkçe ${g.name} Manga ve Fiyatları`,
    description: genreIntro(g.slug, g.name, g.series),
    ogTitle: `${g.name} Mangaları`,
    path: `/tur/${g.slug}`,
    keywords: [`${lower} manga`, `${lower} mangaları`, `en iyi ${lower} mangaları`, `${lower} manga önerileri`, `türkçe ${lower} manga`],
    noindex: g.series < MIN_SERIES,
  });
  return guide && g.series >= MIN_SERIES ? { ...meta, alternates: { canonical: `/${guide.slug}` } } : meta;
}

export default async function GenrePage({ params }: Props) {
  const g = await find((await params).slug);
  if (!g) notFound();
  const [list, genres] = await Promise.all([cachedShelfSeries(undefined, g.slug), listGenres()]);
  const top = [...list].sort((a, b) => b.volumes - a.volumes || a.title.localeCompare(b.title, "tr")).slice(0, 30);
  const jsonLd = [
    breadcrumbLd([
      { name: "Ana sayfa", path: "/" },
      { name: "Manga türleri", path: "/tur" },
      { name: `${g.name} mangaları`, path: `/tur/${g.slug}` },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: `En iyi ${g.name} mangaları`,
      numberOfItems: list.length,
      itemListElement: top.map((s, i) => ({ "@type": "ListItem", position: i + 1, name: s.title, url: `${SITE_URL}/seri/${s.slug}` })),
    },
  ];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />
      <SeriesCatalog
        shelves={catalogShelves(list)}
        title={`${g.name} mangaları`}
        intro={`${list.length} Türkçe ${g.name.toLocaleLowerCase("tr")} manga serisi`}
        crumbs={[
          { label: "Ana sayfa", href: "/" },
          { label: "Manga türleri", href: "/tur" },
          { label: g.name },
        ]}
      >
        <p className="max-w-3xl text-sm leading-relaxed opacity-90">{genreIntro(g.slug, g.name, list.length)}</p>
      </SeriesCatalog>
      <section className="mag-sec border-t border-[var(--glass-border)]" aria-labelledby="diger-turler">
        <div className="mag-in">
          <div className="mag-hd">
            <h2 id="diger-turler">Diğer manga türleri</h2>
            <Link href="/tur">Tüm türler</Link>
          </div>
          <nav aria-label="Manga türleri" className="flex flex-wrap gap-x-5 gap-y-1.5">
            {genres.filter((x) => x.slug !== g.slug).map((x) => (
              <Link key={x.slug} href={`/tur/${x.slug}`} className="text-sm hover:underline">
                {x.name} ({x.series})
              </Link>
            ))}
          </nav>
        </div>
      </section>
    </>
  );
}
