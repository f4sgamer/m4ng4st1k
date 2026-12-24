import type { ShelfSeries } from "@/db/queries";
import { fold } from "./text";

/** Rafların kitaplıktaki sırası; listede olmayanlar ve "Diğer" sona kalır. */
export const SHELF_ORDER = ["Shonen", "Seinen", "Shoujo", "Romantik", "Fantastik", "Isekai", "Aksiyon", "Korku", "Gizem", "Bilim Kurgu", "Komedi", "Günlük Yaşam", "Tarihi", "Webtoon", "Disney ve Çocuk", "Diğer"];

export type ShelfItem = Omit<ShelfSeries, "searchText"> & { name: string; find: string; summary: string };
export type Shelf = { name: string; id: string; items: ShelfItem[] };

/** Katalog ızgarasının (istemci) ihtiyaç duyduğu alanlar; açıklama/özet gibi büyük alanlar gönderilmez. */
export type CatalogItem = Pick<ShelfItem, "id" | "slug" | "title" | "name" | "publisher" | "volumes" | "coverUrl" | "minPrice" | "find" | "genres">;
export type CatalogShelf = { name: string; id: string; items: CatalogItem[] };

/** Rafları katalog için inceltir: /manga sayfasının HTML/RSC yükü yüzlerce KB küçülür. */
export function catalogShelves(list: ShelfSeries[]): CatalogShelf[] {
  return buildShelves(list).map((s) => ({
    name: s.name,
    id: s.id,
    items: s.items.map(({ id, slug, title, name, publisher, volumes, coverUrl, minPrice, find, genres }) => ({ id, slug, title, name, publisher, volumes, coverUrl, minPrice, find, genres })),
  }));
}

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

export type PersonalShelfRow = ShelfSeries & {
  hasNote: boolean; rating: number | null; readCount: number; totalVolumes: number; addedAt: number | null;
};
export type PersonalShelfItem = ShelfItem & {
  hasNote: boolean; rating: number | null; readCount: number; totalVolumes: number; addedAt: number | null;
  /** Serinin çıkan bütün ciltleri rafta */
  complete: boolean;
  /** Son 7 günde rafa girdi */
  fresh: boolean;
  /** Gökkuşağı sıralaması için sırt renginin tonu (0–360, gri = 400) */
  hue: number;
};
export type PersonalShelf = { name: string; id: string; items: PersonalShelfItem[] };

/** Sırt renginin ton açısı; gökkuşağı dizilişinde kullanılır. Beyaz zeminli sırtlar sona kalır. */
export function hueOf(s: { title: string; tone: string | null }): number {
  const st = spineStyle(s);
  const c = st.back === "#ffffff" ? st.ink : st.back;
  const hsl = /^hsl\((\d+)/.exec(c);
  if (hsl) return Number(hsl[1]) + (st.back === "#ffffff" ? 0.5 : 0);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (d < 0.08) return 400;
  return 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
}

const WEEK = 7 * 86_400_000;

export function toPersonalItem(row: PersonalShelfRow, now = Date.now()): PersonalShelfItem {
  const { searchText, ...rest } = row;
  return {
    ...rest,
    name: shortTitle(row.title),
    find: searchText,
    summary: autoSummary(row),
    complete: row.totalVolumes > 0 && row.volumes >= row.totalVolumes,
    fresh: row.addedAt !== null && now - row.addedAt < WEEK,
    hue: hueOf(row),
  };
}

type ArrangeOpts = { group?: "tur" | "yayinevi" | "tek"; sort?: "alfabe" | "renk" | "cilt" | "puan" | "yeni" | "okuma" };

const sorters: Record<NonNullable<ArrangeOpts["sort"]>, (a: PersonalShelfItem, b: PersonalShelfItem) => number> = {
  alfabe: (a, b) => a.name.localeCompare(b.name, "tr"),
  renk: (a, b) => a.hue - b.hue || a.name.localeCompare(b.name, "tr"),
  cilt: (a, b) => b.volumes - a.volumes || a.name.localeCompare(b.name, "tr"),
  puan: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.name.localeCompare(b.name, "tr"),
  yeni: (a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0),
  okuma: (a, b) => b.readCount / Math.max(1, b.volumes) - a.readCount / Math.max(1, a.volumes) || a.name.localeCompare(b.name, "tr"),
};

/** Kişisel rafları kullanıcının seçtiği gruplama ve sıralamayla dizer. */
export function buildPersonalShelves(list: PersonalShelfRow[], opts: ArrangeOpts = {}): PersonalShelf[] {
  const items = list.map((r) => toPersonalItem(r));
  const group = opts.group ?? "tur";
  const sort = sorters[opts.sort ?? "alfabe"];
  if (group === "tek") return items.length ? [{ name: "Tüm Rafım", id: "tum", items: items.sort(sort) }] : [];
  const by = new Map<string, PersonalShelfItem[]>();
  for (const it of items) {
    const key = group === "yayinevi" ? it.publisher : it.shelf;
    by.set(key, [...(by.get(key) ?? []), it]);
  }
  const rank = (n: string) => (n === "Diğer" ? 999 : SHELF_ORDER.indexOf(n) < 0 ? 500 : SHELF_ORDER.indexOf(n));
  const entries = [...by].sort((a, b) =>
    group === "yayinevi" ? b[1].length - a[1].length || a[0].localeCompare(b[0], "tr") : rank(a[0]) - rank(b[0]),
  );
  return entries.map(([name, its]) => ({ name, id: fold(name).replace(/ /g, "-"), items: its.sort(sort) }));
}

/** Kitaplıktaki okuma/tamamlanma süzgeçleri. */
export const SHELF_STATUS = {
  okunuyor: "Okunuyor",
  baslanmadi: "Başlanmadı",
  bitti: "Bitti",
  eksik: "Eksiği var",
  tam: "Tam seri",
} as const;
export type ShelfStatus = keyof typeof SHELF_STATUS;

export function hasStatus(i: Pick<PersonalShelfItem, "readCount" | "volumes" | "complete">, s: ShelfStatus): boolean {
  switch (s) {
    case "okunuyor": return i.readCount > 0 && i.readCount < i.volumes;
    case "baslanmadi": return i.readCount === 0;
    case "bitti": return i.volumes > 0 && i.readCount >= i.volumes;
    case "eksik": return !i.complete;
    case "tam": return i.complete;
  }
}

/** İlk çizim için tahmin; tarayıcı gerçek genişliğe göre düzeltir. */
export const isPhone = (h: Headers) => /Mobi|Android|iPhone/i.test(h.get("user-agent") ?? "");
