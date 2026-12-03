import type { ShelfSeries } from "@/db/queries";
import { fold } from "./text";

/** Rafların kitaplıktaki sırası; listede olmayanlar ve "Diğer" sona kalır. */
export const SHELF_ORDER = ["Shonen", "Seinen", "Shoujo", "Romantik", "Fantastik", "Isekai", "Aksiyon", "Korku", "Gizem", "Bilim Kurgu", "Komedi", "Günlük Yaşam", "Tarihi", "Webtoon", "Disney ve Çocuk", "Diğer"];

export type ShelfItem = Omit<ShelfSeries, "searchText"> & { name: string; find: string; summary: string };
export type Shelf = { name: string; id: string; items: ShelfItem[] };

/** "Ölüm Defteri / Death Note" sırta sığsın diye ilk ad. */
export const shortTitle = (t: string) => t.split(" / ")[0];

const PALETTE = ["#b3152a", "#0b4f9e", "#00713d", "#5b2a86", "#2a2d30", "#b84300", "#006d77", "#8a1c5a", "#3d4b54", "#111111"];
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Kapağın baskın rengi; gri ve siyah kapaklarda paletten seçilir, açıklık eşitlenir. */
export function toneFor(s: { title: string; tone: string | null }): string {
  const fallback = PALETTE[hash(s.title) % PALETTE.length];
  if (!s.tone || !/^#[0-9a-f]{6}$/i.test(s.tone)) return fallback;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(s.tone!.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (d < 0.14) return fallback;
  const h = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
  return `hsl(${Math.round(h)} ${Math.round(55 + Math.min(d, 0.6) * 50)}% 36%)`;
}

const KINDS = ["plain", "cap", "plain", "foot", "plain", "bands"] as const;
/** Gerçek raftaki gibi: kimi sırt koyu, kimi beyaz zeminli, kimi bantlı. */
export function spineStyle(s: { title: string; tone: string | null }) {
  const n = hash(s.title + "sırt"), tone = toneFor(s), pale = n % 7 < 2;
  return { kind: KINDS[(n >>> 3) % KINDS.length], back: pale ? "#ffffff" : tone, ink: pale ? tone : "#ffffff" };
}
/** Sırt kalınlığı cilt sayısıyla artar; yükseklik seriye göre hafifçe değişir. */
export const spineSize = (s: { title: string; volumes: number }) => ({
  w: Math.round(30 + Math.min(s.volumes, 40) * 0.75),
  h: 172 + (hash(s.title) % 6) * 6,
});

export function autoSummary(s: Pick<ShelfSeries, "description" | "author" | "publisher" | "shelf" | "volumes" | "title">): string {
  if (s.description) return s.description;
  const who = s.author ? `${s.author} imzalı` : "Türkçe yayımlanan";
  return `${who}, ${s.publisher} tarafından basılan ${s.volumes === 1 ? "tek ciltlik eser" : `${s.volumes} ciltlik seri`}.`;
}

export function buildShelves(list: ShelfSeries[]): Shelf[] {
  const by = new Map<string, ShelfItem[]>();
  for (const { searchText, ...s } of list) {
    const item = { ...s, name: shortTitle(s.title), find: searchText, summary: autoSummary(s) };
    by.set(s.shelf, [...(by.get(s.shelf) ?? []), item]);
  }
  const rank = (n: string) => (n === "Diğer" ? 999 : SHELF_ORDER.indexOf(n) < 0 ? 500 : SHELF_ORDER.indexOf(n));
  return [...by].sort((a, b) => rank(a[0]) - rank(b[0])).map(([name, items]) => ({
    name, id: fold(name).replace(/ /g, "-"), items: items.sort((a, b) => a.name.localeCompare(b.name, "tr")),
  }));
}

export type PersonalShelfItem = ShelfItem & { hasNote: boolean; rating: number | null };
export type PersonalShelf = { name: string; id: string; items: PersonalShelfItem[] };

export function buildPersonalShelves(list: (ShelfSeries & { hasNote: boolean; rating: number | null })[]): PersonalShelf[] {
  const byMeta = new Map(list.map((x) => [x.id, { hasNote: x.hasNote, rating: x.rating }]));
  return buildShelves(list).map((sh) => ({
    ...sh,
    items: sh.items.map((it) => ({
      ...it,
      hasNote: byMeta.get(it.id)?.hasNote ?? false,
      rating: byMeta.get(it.id)?.rating ?? null,
    })),
  }));
}

/** İlk çizim için tahmin; tarayıcı gerçek genişliğe göre düzeltir. */
export const isPhone = (h: Headers) => /Mobi|Android|iPhone/i.test(h.get("user-agent") ?? "");
