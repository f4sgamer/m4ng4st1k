import { compareOffers, shippingFor } from "./pricing";

/** Paketteki bir cilt: [slug, seri, numara, etiket, yayınevi, ISBN'ler, teklifler [mağaza no, fiyat, kargo|null]] */
export type PackItem = [string, string, number, string | null, string, string[], [number, number, number | null][]];
export type PricePack = { v: 1; at: string; stores: string[]; items: PackItem[] };

export type PackRow = {
  id: number; slug: string; series: string; number: number; label: string | null; publisher: string; isbn: string | null;
  altIsbns: string[];
  offers: { store: string; price: number; inStock: boolean; listingShipping: number | null; storeShipping: number | null; freeThreshold: number | null }[];
};

const MAX_OFFERS = 5;

/** Veritabanı satırlarını küçük, indirilebilir bir pakete çevirir (yalnızca stoktaki teklifler, ucuzdan pahalıya). */
export function buildPricePack(data: PackRow[], now: Date): PricePack {
  const stores: string[] = [];
  const storeIdx = new Map<string, number>();
  const idx = (name: string) => {
    let i = storeIdx.get(name);
    if (i === undefined) { i = stores.length; stores.push(name); storeIdx.set(name, i); }
    return i;
  };
  const items: PackItem[] = data.map((r) => {
    const offers = r.offers
      .filter((o) => o.inStock)
      .map((o) => { const shipping = shippingFor(o); return { ...o, shipping, total: shipping === null ? null : o.price + shipping }; })
      .sort(compareOffers)
      .slice(0, MAX_OFFERS)
      .map((o) => [idx(o.store), o.price, o.shipping] as [number, number, number | null]);
    const isbns = [...new Set([r.isbn, ...r.altIsbns].filter((x): x is string => Boolean(x)))];
    return [r.slug, r.series, r.number, r.label, r.publisher, isbns, offers];
  });
  return { v: 1, at: now.toISOString(), stores, items };
}

export type OfflineHit = {
  slug: string; series: string; number: number; label: string | null; publisher: string;
  offers: { store: string; price: number; shipping: number | null }[];
};

/** ISBN'e göre paket içinde arar. */
export function findInPack(pack: PricePack, isbn: string): OfflineHit | null {
  const it = pack.items.find((x) => x[5].includes(isbn));
  if (!it) return null;
  return {
    slug: it[0], series: it[1], number: it[2], label: it[3], publisher: it[4],
    offers: it[6].map(([s, price, shipping]) => ({ store: pack.stores[s] ?? "?", price, shipping })),
  };
}
