export type HistoryPoint = { storeId: number; listingId: number; price: number; inStock: boolean; at: number };
export type ChartRow = { t: number } & Record<string, number | null>;

const DAY = 86_400_000;

/**
 * Değişim kayıtlarını günlük satırlara açar. Mağazanın birden çok ilanı varsa günün en düşük stoklu fiyatı alınır;
 * stokta olmadığı günler boş (null) kalır.
 */
export function dailySeries(points: HistoryPoint[], days: number, now: number): ChartRow[] {
  const stores = [...new Set(points.map((p) => p.storeId))];
  const sorted = [...points].sort((a, b) => a.at - b.at);
  const first = sorted[0]?.at;
  if (first === undefined) return [];
  const out: ChartRow[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const t = now - i * DAY;
    if (t < first - DAY) continue;
    const last = new Map<number, HistoryPoint>();
    for (const p of sorted) { if (p.at > t) break; last.set(p.listingId, p); }
    const row = { t } as ChartRow;
    for (const s of stores) {
      const prices = [...last.values()].filter((p) => p.storeId === s && p.inStock).map((p) => p.price);
      row[`s${s}`] = prices.length ? Math.min(...prices) : null;
    }
    if (stores.some((s) => row[`s${s}`] !== null)) out.push(row);
  }
  return out;
}

export function lowest(rows: ChartRow[]): { price: number; t: number } | null {
  let best: { price: number; t: number } | null = null;
  for (const r of rows) for (const [k, v] of Object.entries(r))
    if (k !== "t" && v !== null && (!best || v < best.price)) best = { price: v, t: r.t };
  return best;
}

export type LogCell = { id: number; price: number | null; prev: number | null; changed: boolean };
export type LogEntry = { t: number; cells: LogCell[]; min: number | null; cheapest: number[]; first: boolean };

/**
 * Tablo görünümü: yalnızca verilen mağazalarda fiyatı/stoğu değişen günler, en yeni üstte.
 * Her hücre bir önceki kayda göre değişimi, her satır o günün en ucuz mağaza(lar)ını taşır.
 */
export function priceLog(rows: ChartRow[], storeIds: number[]): LogEntry[] {
  const out: LogEntry[] = [];
  rows.forEach((r, i) => {
    const prev = i ? rows[i - 1] : null;
    const cells = storeIds.map((id) => {
      const price = r[`s${id}`] ?? null;
      const before = prev ? (prev[`s${id}`] ?? null) : null;
      return { id, price, prev: before, changed: prev !== null && price !== before };
    });
    if (prev && !cells.some((c) => c.changed)) return;
    const prices = cells.map((c) => c.price).filter((x): x is number => x !== null);
    const min = prices.length ? Math.min(...prices) : null;
    out.push({ t: r.t, cells, min, cheapest: min === null ? [] : cells.filter((c) => c.price === min).map((c) => c.id), first: !prev });
  });
  return out.reverse();
}
