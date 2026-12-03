export const SORTS = {
  populer: "Popülerlik",
  ucuz: "En ucuz",
  kargolu: "Kargo dahil en ucuz",
  indirim: "En çok indirim",
  yeni: "En yeni",
} as const;
export type SortKey = keyof typeof SORTS;

export type Filters = {
  q: string; sort: SortKey; page: number; yayinevi: string[]; tur: string[]; magaza: string[];
  min: number | null; max: number | null; stok: boolean; kargo: boolean; bitti: boolean; dip: boolean; yenistok: boolean;
};
export type Params = Record<string, string | string[] | undefined>;

const slugs = (v: string | string[] | undefined) =>
  [...new Set((Array.isArray(v) ? v : v ? [v] : []).filter((x) => /^[a-z0-9-]{1,80}$/.test(x)))].slice(0, 30);
const money = (v: string | string[] | undefined) => {
  if (typeof v !== "string" || !v.trim()) return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 100_000 ? Math.round(n) : null;
};

export function parseFilters(p: Params): Filters {
  const n = Number(p.sayfa);
  let min = money(p.min), max = money(p.max);
  if (min !== null && max !== null && min > max) [min, max] = [max, min];
  return {
    q: typeof p.q === "string" ? p.q.slice(0, 100).trim() : "",
    sort: typeof p.sirala === "string" && Object.hasOwn(SORTS, p.sirala) ? (p.sirala as SortKey) : "populer",
    page: Number.isInteger(n) && n > 0 && n < 10_000 ? n : 1,
    yayinevi: slugs(p.yayinevi), tur: slugs(p.tur), magaza: slugs(p.magaza), min, max,
    stok: p.stok === "1", kargo: p.kargo === "1", bitti: p.bitti === "1", dip: p.dip === "1", yenistok: p.yenistok === "1",
  };
}

export function filterUrl(f: Filters, change: Partial<Filters> = {}): string {
  const x = { ...f, page: 1, ...change };
  const u = new URLSearchParams();
  if (x.q) u.set("q", x.q);
  for (const k of ["yayinevi", "tur", "magaza"] as const) x[k].forEach((v) => u.append(k, v));
  if (x.min !== null) u.set("min", String(x.min));
  if (x.max !== null) u.set("max", String(x.max));
  for (const k of ["stok", "kargo", "bitti", "dip", "yenistok"] as const) if (x[k]) u.set(k, "1");
  if (x.sort !== "populer") u.set("sirala", x.sort);
  if (x.page > 1) u.set("sayfa", String(x.page));
  const s = u.toString();
  return s ? `/ara?${s}` : "/ara";
}

export const activeCount = (f: Filters) =>
  f.yayinevi.length + f.tur.length + f.magaza.length + [f.min !== null || f.max !== null, f.stok, f.kargo, f.bitti, f.dip, f.yenistok].filter(Boolean).length;
export const CLEAR: Partial<Filters> = { yayinevi: [], tur: [], magaza: [], min: null, max: null, stok: false, kargo: false, bitti: false, dip: false, yenistok: false };
