/** Bir cildin gösterilecek tek indirimi: yüzde ile yanındaki "eski" fiyat her zaman aynı kıyastan gelir. */
export type Discount = { pct: number; from: number; kind: "gecmis" | "liste" };

type Priced = { price: number | null; listPrice?: number | null; refPrice?: number | null };

const off = (price: number, from: number) => Math.round((1 - price / from) * 100);

/**
 * Fiyat geçmişindeki düşüş ile liste fiyatı indiriminden büyük olanı döner (%5 altı sayılmaz).
 * `list: false` yalnızca fiyat geçmişini dikkate alır.
 */
export function bestDiscount(v: Priced, { list = true }: { list?: boolean } = {}): Discount | null {
  const { price } = v;
  if (price === null || price <= 0) return null;
  const found: Discount[] = [];
  if (v.refPrice && v.refPrice > price) found.push({ pct: off(price, v.refPrice), from: v.refPrice, kind: "gecmis" });
  if (list && v.listPrice && v.listPrice > price) found.push({ pct: off(price, v.listPrice), from: v.listPrice, kind: "liste" });
  const best = found.sort((a, b) => b.pct - a.pct)[0];
  return best && best.pct >= 5 ? best : null;
}
