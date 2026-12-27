import type { CuratedSeries } from "@/db/queries";
import { fold, searchTokens, seriesMatchScore, slugify } from "./text";

/** Keşfet kartlarının ihtiyaç duyduğu alanlar; açıklama yalnızca öne çıkan seçkide taşınır (sayfa hafif kalsın). */
export type DiscoverSeries = Pick<
  CuratedSeries,
  "id" | "slug" | "title" | "publisher" | "author" | "volumes" | "inStockCount" | "totalCost" | "avgPrice" | "coverUrl" | "completed" | "genres" | "popularity" | "latestAt"
>;
export type SpotlightSeries = DiscoverSeries & { description: string };

export const STATUSES = [
  { id: "bitmis", label: "Tamamlanmış" },
  { id: "suren", label: "Devam ediyor" },
] as const;
export const LENGTHS = [
  { id: "tek", label: "Tek cilt", min: 1, max: 1 },
  { id: "kisa", label: "2–5 cilt", min: 2, max: 5 },
  { id: "orta", label: "6–12 cilt", min: 6, max: 12 },
  { id: "uzun", label: "13+ cilt", min: 13, max: Infinity },
] as const;
export const SORTS = [
  { id: "populer", label: "En popüler" },
  { id: "yeni", label: "Yeni cildi çıkan" },
  { id: "ucuz", label: "Takımı en ucuz" },
  { id: "cilt", label: "Cilt başı en ucuz" },
] as const;
/** Bütçe kaydırıcısının durakları (TL); son durak "sınır yok" anlamına gelir. */
export const BUDGETS = [250, 500, 750, 1000, 1500, 2000, 3000, 5000] as const;
export const PAGE = 24;

export type DiscoverFilters = {
  q: string;
  genres: string[];
  budget: number | null;
  length: (typeof LENGTHS)[number]["id"] | null;
  status: (typeof STATUSES)[number]["id"] | null;
  sort: (typeof SORTS)[number]["id"];
  shown: number;
  /** Asistan sohbeti açık mı; adreste durur ki seriden geri dönünce öneriler yerinde olsun. */
  chat: boolean;
};
export const NO_FILTER: DiscoverFilters = { q: "", genres: [], budget: null, length: null, status: null, sort: "populer", shown: PAGE, chat: false };

const pick = <T extends string>(list: readonly { id: T }[], v: string | null) => list.find((x) => x.id === v)?.id ?? null;

export function parseFilters(sp: { get(k: string): string | null }): DiscoverFilters {
  const budget = Number(sp.get("butce"));
  const shown = Number(sp.get("adet"));
  return {
    q: (sp.get("q") ?? "").slice(0, 80),
    genres: [...new Set((sp.get("tur") ?? "").split(",").filter(Boolean))].slice(0, 6),
    budget: (BUDGETS as readonly number[]).includes(budget) ? budget : null,
    length: pick(LENGTHS, sp.get("uzunluk")),
    status: pick(STATUSES, sp.get("durum")),
    sort: pick(SORTS, sp.get("sirala")) ?? "populer",
    shown: Number.isInteger(shown) && shown > PAGE ? Math.min(shown, 960) : PAGE,
    chat: sp.get("asistan") === "1",
  };
}

export function filterQuery(f: DiscoverFilters): string {
  const p: string[] = [];
  if (f.q.trim()) p.push(`q=${encodeURIComponent(f.q.trim())}`);
  if (f.genres.length) p.push(`tur=${f.genres.map(encodeURIComponent).join(",")}`);
  if (f.budget) p.push(`butce=${f.budget}`);
  if (f.length) p.push(`uzunluk=${f.length}`);
  if (f.status) p.push(`durum=${f.status}`);
  if (f.sort !== "populer") p.push(`sirala=${f.sort}`);
  if (f.shown > PAGE) p.push(`adet=${f.shown}`);
  if (f.chat) p.push("asistan=1");
  return p.join("&");
}

/** Süzgeç sonuç vermeyince asistana aktarılan istek. */
export function askFromFilters(f: DiscoverFilters, genreNames: string[]): string {
  const want = [
    genreNames.length ? `türü ${genreNames.join(" ve ")}` : "",
    LENGTHS.find((l) => l.id === f.length)?.label.toLocaleLowerCase("tr-TR") ?? "",
    f.status === "bitmis" ? "tamamlanmış" : f.status === "suren" ? "devam eden" : "",
    f.budget ? `takımı en fazla ${f.budget} TL` : "",
  ].filter(Boolean).join(", ");
  const q = f.q.trim();
  if (q) return `“${q}” arıyorum${want ? ` (${want})` : ""}. Buna uyan mangalar önerir misin?`;
  return `Şuna uyan bir manga arıyorum: ${want || "sürükleyici bir seri"}. Tam uyan yoksa en yakınlarını öner.`;
}

/** Sıralama tek başına filtre sayılmaz ama rafları gizler: kullanıcı listeye bakmak istiyor demektir. */
export const filterCount = (f: DiscoverFilters) => f.genres.length + (f.budget ? 1 : 0) + (f.length ? 1 : 0) + (f.status ? 1 : 0);
export const isBrowsing = (f: DiscoverFilters) => !f.q.trim() && filterCount(f) === 0 && f.sort === "populer";

const byPopularity = (a: DiscoverSeries, b: DiscoverSeries) => b.popularity - a.popularity || a.totalCost - b.totalCost;
const COMPARE: Record<DiscoverFilters["sort"], (a: DiscoverSeries, b: DiscoverSeries) => number> = {
  populer: byPopularity,
  yeni: (a, b) => (b.latestAt ?? "").localeCompare(a.latestAt ?? "") || b.id - a.id,
  ucuz: (a, b) => a.totalCost - b.totalCost || byPopularity(a, b),
  cilt: (a, b) => a.avgPrice - b.avgPrice || byPopularity(a, b),
};

export function applyFilters<T extends DiscoverSeries>(catalog: T[], f: DiscoverFilters): T[] {
  const len = LENGTHS.find((l) => l.id === f.length);
  let list = catalog.filter(
    (s) =>
      (!f.status || s.completed === (f.status === "bitmis")) &&
      (!len || (s.volumes >= len.min && s.volumes <= len.max)) &&
      // Eksik ciltli serinin toplamı olduğundan ucuz görünür; bütçeye yalnızca tamamı alınabilen girer.
      (!f.budget || (s.inStockCount === s.volumes && s.totalCost <= f.budget * 100)) &&
      (!f.genres.length || f.genres.every((g) => s.genres.some((n) => slugify(n) === g))),
  );
  const tokens = searchTokens(f.q);
  if (tokens.length) {
    const exact = list.filter((s) => {
      const hay = fold(`${s.title} ${s.author ?? ""} ${s.publisher}`);
      return tokens.every((t) => hay.includes(t));
    });
    // Birebir eşleşme yoksa yazım hatasını hoş gör.
    list = exact.length ? exact : f.q.trim().length < 3 ? [] : list.filter((s) => seriesMatchScore(f.q, s.title, [], s.author) >= 0.52);
  }
  return [...list].sort(COMPARE[f.sort]);
}

export type GenreOption = { slug: string; name: string; n: number };
export function genreOptions(catalog: DiscoverSeries[]): GenreOption[] {
  const m = new Map<string, GenreOption>();
  for (const s of catalog)
    for (const name of s.genres) {
      const slug = slugify(name);
      const g = m.get(slug);
      if (g) g.n++;
      else m.set(slug, { slug, name, n: 1 });
    }
  return [...m.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, "tr"));
}

export type GenreTile = GenreOption & { coverUrl: string | null; title: string };
/** Her tür kutusuna, başka kutuda kullanılmamış en popüler kapak. */
export function genreTiles(catalog: DiscoverSeries[], limit: number): GenreTile[] {
  const used = new Set<number>();
  const sorted = [...catalog].sort(byPopularity);
  const options = genreOptions(catalog).slice(0, limit);
  // Az serili tür önce seçer; yoksa kapağını kalabalık türe kaptırır.
  const tiles = options.toReversed().map((g) => {
    const inGenre = sorted.filter((s) => s.coverUrl && s.genres.includes(g.name));
    const s = inGenre.find((x) => !used.has(x.id)) ?? inGenre[0];
    if (s) used.add(s.id);
    return { ...g, coverUrl: s?.coverUrl ?? null, title: s?.title ?? g.name };
  });
  return tiles.reverse();
}

export type Rail = { id: string; title: string; note: string; filters: DiscoverFilters; items: DiscoverSeries[] };
const RAILS: { id: string; title: string; note: string; f: Partial<DiscoverFilters> }[] = [
  { id: "bitmis", title: "Sonu belli seriler", note: "Türkçede tamamlandı, yeni cilt beklemezsin.", f: { status: "bitmis" } },
  { id: "butce", title: "1.000 TL'ye tam takım", note: "Bütün ciltleri stokta olan seriler.", f: { budget: 1000 } },
  { id: "yeni", title: "Yeni cildi çıkanlar", note: "En son cilt alan seriler.", f: { sort: "yeni" } },
  { id: "uzun", title: "Uzun soluklu maceralar", note: "13 cilt ve üzeri.", f: { length: "uzun" } },
];
/** Filtre yokken gösterilen raflar; aynı seri iki rafta görünmez. */
export function buildRails(catalog: DiscoverSeries[], size = 12): Rail[] {
  const used = new Set<number>();
  return RAILS.map(({ f, ...r }) => {
    const filters = { ...NO_FILTER, ...f };
    const items = applyFilters(catalog, filters)
      .filter((s) => !used.has(s.id) && s.coverUrl && (r.id !== "butce" || s.volumes > 1))
      .slice(0, size);
    items.forEach((s) => used.add(s.id));
    return { ...r, filters, items };
  }).filter((r) => r.items.length >= 4);
}

export function toDiscoverSeries(s: CuratedSeries): DiscoverSeries {
  const { id, slug, title, publisher, author, volumes, inStockCount, totalCost, avgPrice, coverUrl, completed, genres, popularity, latestAt } = s;
  return { id, slug, title, publisher, author, volumes, inStockCount, totalCost, avgPrice, coverUrl, completed, genres, popularity, latestAt };
}

/** Öne çıkan seçki: kapağı, açıklaması ve türü olan, bütün ciltleri stokta bulunan popüler seriler. */
export function spotlightPool(catalog: CuratedSeries[], limit = 30): SpotlightSeries[] {
  return catalog
    .filter((s) => s.coverUrl && s.genres.length && s.inStockCount === s.volumes)
    .map((s) => ({ ...toDiscoverSeries(s), description: (s.description ?? "").replace(/\s*Bu serinin animesi bulunamadı\.?/i, "").trim() }))
    .filter((s) => s.description.length >= 60)
    .sort(byPopularity)
    .slice(0, limit);
}
