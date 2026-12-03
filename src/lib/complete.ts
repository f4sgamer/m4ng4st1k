export type CompleteOffer = { listingId: number; volumeId: number; storeId: number; store: string; price: number; fee: number | null; freeThreshold: number | null };
export type Basket = { storeId: number; store: string; count: number; subtotal: number; shipping: number | null };
export type Plan = { picks: Map<number, CompleteOffer>; baskets: Basket[]; subtotal: number; missing: number[]; total: number | null };

function basketsOf(picks: Iterable<CompleteOffer>): Basket[] {
  const by = new Map<number, { o: CompleteOffer; count: number; subtotal: number }>();
  for (const o of picks) {
    const b = by.get(o.storeId) ?? { o, count: 0, subtotal: 0 };
    b.count++; b.subtotal += o.price;
    by.set(o.storeId, b);
  }
  return [...by.values()].map(({ o, count, subtotal }) => ({
    storeId: o.storeId, store: o.store, count, subtotal,
    shipping: o.freeThreshold !== null && subtotal >= o.freeThreshold ? 0 : o.fee,
  })).sort((a, b) => b.subtotal - a.subtotal);
}

function plan(volumeIds: number[], offers: CompleteOffer[]): Plan {
  const picks = new Map<number, CompleteOffer>();
  for (const o of offers) {
    const cur = picks.get(o.volumeId);
    if (volumeIds.includes(o.volumeId) && (!cur || o.price < cur.price)) picks.set(o.volumeId, o);
  }
  const baskets = basketsOf(picks.values());
  const subtotal = baskets.reduce((n, b) => n + b.subtotal, 0);
  const shipping = baskets.every((b) => b.shipping !== null) ? baskets.reduce((n, b) => n + b.shipping!, 0) : null;
  return { picks, baskets, subtotal, missing: volumeIds.filter((v) => !picks.has(v)), total: shipping === null ? null : subtotal + shipping };
}

/** Her cildi en ucuz mağazadan seçer; ayrıca aynı ciltlerin tamamını tek mağazadan almanın en ucuz yolunu bulur. */
export function completeSeries(volumeIds: number[], offers: CompleteOffer[]) {
  const best = plan(volumeIds, offers);
  const available = [...best.picks.keys()];
  const single = [...new Set(offers.map((o) => o.storeId))]
    .map((s) => plan(available, offers.filter((o) => o.storeId === s)))
    .filter((p) => available.length > 0 && p.missing.length === 0)
    .sort((a, b) => a.subtotal - b.subtotal)[0] ?? null;
  return { best, single: best.baskets.length > 1 ? single : null };
}
