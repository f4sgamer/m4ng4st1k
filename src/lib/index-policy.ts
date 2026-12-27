import type { CuratedSeries } from "@/db/queries";
import { SEO_KEYWORDS, type KwKind, type SeoKeyword } from "./seo-keywords";
import { fold } from "./text";

/**
 * Hangi liste sayfaları arama motoruna açılır? Sayfaların robots etiketi ile site haritası aynı kuralı kullanır.
 * Birkaç seriden oluşan liste ziyaretçiye açık kalır ama dizine girmez; seri sayısı artınca kendiliğinden açılır.
 */
export const MIN_SERIES = 5;

const genreKey = (name: string) => fold(name).replace(/ /g, "-");
type S = Pick<CuratedSeries, "title" | "author" | "description" | "genres">;

export const inGenre = (s: Pick<S, "genres">, genreSlug: string) => s.genres.some((g) => genreKey(g) === genreSlug);

export function inTheme(s: S, terms: readonly string[]): boolean {
  const hay = fold(`${s.title} ${s.author ?? ""} ${s.description ?? ""}`);
  return terms.some((t) => hay.includes(fold(t)));
}

/** Yalnızca tür ve konu listeleri seri sayısına bağlıdır. */
export const countsSeries = (k: KwKind) => k.t === "genre" || k.t === "theme";

export function keywordIndexable(k: SeoKeyword, all: S[]): boolean {
  const kind = k.kind;
  if (kind.t === "genre") return all.filter((s) => inGenre(s, kind.genre)).length >= MIN_SERIES;
  if (kind.t === "theme") return all.filter((s) => inTheme(s, kind.terms)).length >= MIN_SERIES;
  return true;
}

/** Aynı listeyi anlatan daha kapsamlı rehber sayfası; varsa asıl (canonical) adres odur. */
export const genreGuide = (slug: string) => SEO_KEYWORDS.find((k) => k.kind.t === "genre" && k.kind.genre === slug);
export const publisherGuide = (slug: string) => SEO_KEYWORDS.find((k) => k.kind.t === "publisher" && k.kind.publisher === slug);
