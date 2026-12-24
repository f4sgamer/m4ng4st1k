/**
 * Kişisel kitaplık görünüm tercihleri. İstemci ve sunucu ortak kullanır:
 * kullanıcı rafının temasını, dizilişini, vitrinini ve yıllık hedefini seçer; herkese açık raf da aynı görünür.
 */

export const SHELF_THEMES = {
  dergi: { label: "Manga Dergisi", hint: "Sarı raflar, mürekkep çerçeve", swatch: ["#fbe27a", "#15152b", "#e1002d"], card: { bg: "#fbe27a", ink: "#15152b", plank: "#15152b", accent: "#e1002d" } },
  mese: { label: "Meşe Ahşap", hint: "Sıcak, klasik kütüphane", swatch: ["#c8935a", "#6b4423", "#f3e3c8"], card: { bg: "#f3e3c8", ink: "#3b2414", plank: "#8a5a32", accent: "#b84300" } },
  ceviz: { label: "Ceviz Çalışma Odası", hint: "Koyu ahşap, abajur ışığı", swatch: ["#5a3a22", "#2a1a10", "#e8b86a"], card: { bg: "#2a1a10", ink: "#fdf6e8", plank: "#6b4526", accent: "#e8b86a" } },
  beyaz: { label: "Beyaz Lake", hint: "Minimal, ferah İskandinav", swatch: ["#ffffff", "#e7e5e4", "#a8a29e"], card: { bg: "#ffffff", ink: "#292524", plank: "#d6d3d1", accent: "#e1002d" } },
  sakura: { label: "Sakura Bahar", hint: "Pembe raflar, düşen yapraklar", swatch: ["#f9c6cf", "#8a1c5a", "#fff0f3"], card: { bg: "#fff0f3", ink: "#8a1c5a", plank: "#f7a8bd", accent: "#db2777" } },
  gece: { label: "Neon Tokyo Gecesi", hint: "Karanlık raflar, ateş böcekleri", swatch: ["#1b1440", "#ff3ea5", "#38f6ff"], card: { bg: "#120c30", ink: "#ffffff", plank: "#ff3ea5", accent: "#38f6ff" } },
  okyanus: { label: "Okyanus Kütüphanesi", hint: "Mavi raflar, yükselen kabarcıklar", swatch: ["#0e3a5c", "#5ec8e5", "#d8f3fb"], card: { bg: "#d8f3fb", ink: "#0e3a5c", plank: "#2b7aa8", accent: "#0e7490" } },
} as const;
export type ShelfTheme = keyof typeof SHELF_THEMES;

export const SHELF_GROUPS = { tur: "Türe göre raflar", yayinevi: "Yayınevine göre", tek: "Tek uzun raf" } as const;
export type ShelfGroup = keyof typeof SHELF_GROUPS;

export const SHELF_SORTS = {
  alfabe: "Alfabetik",
  renk: "Gökkuşağı (renge göre)",
  cilt: "En kalın seri önce",
  puan: "En yüksek puan önce",
  yeni: "Son eklenen önce",
  okuma: "Okuma ilerlemesine göre",
} as const;
export type ShelfSort = keyof typeof SHELF_SORTS;

export const SHELF_VIEWS = { sirt: "Yan sırtlar", kapak: "Kapaklar önde", liste: "Liste" } as const;
export type ShelfView = keyof typeof SHELF_VIEWS;

export type ShelfPrefs = {
  theme: ShelfTheme;
  group: ShelfGroup;
  sort: ShelfSort;
  view: ShelfView;
  /** Rafların arasına biblo, saksı, kedi vb. süsler koy */
  decor: boolean;
  /** Temaya özel ortam animasyonu (yaprak, ateş böceği, kabarcık) */
  ambient: boolean;
  /** Rafın özel adı, ör. "Gece Yarısı Okuma Köşem" */
  title: string;
  /** Kısa tanıtım yazısı */
  bio: string;
  /** Vitrine konan en fazla 6 seri */
  pinned: number[];
  /** Bu yıl rafa eklenecek cilt hedefi; 0 = hedef yok */
  goal: number;
};

export const MAX_PINNED = 6;

export const DEFAULT_SHELF_PREFS: ShelfPrefs = {
  theme: "dergi",
  group: "tur",
  sort: "alfabe",
  view: "sirt",
  decor: true,
  ambient: true,
  title: "",
  bio: "",
  pinned: [],
  goal: 0,
};

const pick = <T extends string>(v: unknown, allowed: Record<T, unknown>, fallback: T): T =>
  typeof v === "string" && Object.hasOwn(allowed, v) ? (v as T) : fallback;

/** Kontrol karakterlerini ve fazla boşluğu temizler, uzunluğu sınırlar. */
const cleanText = (v: unknown, max: number) =>
  typeof v === "string"
    ? v.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max)
    : "";

/** Veritabanından ya da istekten gelen her değeri güvenli tercihe çevirir. */
export function sanitizeShelfPrefs(input: unknown): ShelfPrefs {
  const o = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const d = DEFAULT_SHELF_PREFS;
  const pinned = Array.isArray(o.pinned)
    ? [...new Set(o.pinned.filter((n): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) < 2 ** 31))].slice(0, MAX_PINNED)
    : [];
  const goal = Number.isInteger(o.goal) ? Math.min(5000, Math.max(0, o.goal as number)) : 0;
  return {
    theme: pick(o.theme, SHELF_THEMES, d.theme),
    group: pick(o.group, SHELF_GROUPS, d.group),
    sort: pick(o.sort, SHELF_SORTS, d.sort),
    view: pick(o.view, SHELF_VIEWS, d.view),
    decor: typeof o.decor === "boolean" ? o.decor : d.decor,
    ambient: typeof o.ambient === "boolean" ? o.ambient : d.ambient,
    title: cleanText(o.title, 48),
    bio: cleanText(o.bio, 180),
    pinned,
    goal,
  };
}
