export type CompleteOffer = {
  listingId: number; volumeId: number; storeId: number; store: string; storeSlug?: string;
  price: number; fee: number | null; freeThreshold: number | null;
};
export type BasketItem = { listingId: number; volumeId: number; price: number };
export type Basket = {
  storeId: number; store: string; storeSlug?: string; count: number; subtotal: number;
  shipping: number | null; freeThreshold: number | null; items: BasketItem[];
};
export type Plan = { picks: Map<number, CompleteOffer>; baskets: Basket[]; subtotal: number; missing: number[]; total: number | null };

function basketsOf(picks: Iterable<CompleteOffer>): Basket[] {
  const by = new Map<number, { o: CompleteOffer; count: number; subtotal: number; items: BasketItem[] }>();
  for (const o of picks) {
    const b = by.get(o.storeId) ?? { o, count: 0, subtotal: 0, items: [] };
    b.count++; b.subtotal += o.price;
    b.items.push({ listingId: o.listingId, volumeId: o.volumeId, price: o.price });
    by.set(o.storeId, b);
  }
  return [...by.values()].map(({ o, count, subtotal, items }) => ({
    storeId: o.storeId, store: o.store, storeSlug: o.storeSlug, count, subtotal,
    freeThreshold: o.freeThreshold,
    shipping: o.freeThreshold !== null && subtotal >= o.freeThreshold ? 0 : o.fee,
    items,
  })).sort((a, b) => b.subtotal - a.subtotal);
}

function buildPlan(volumeIds: number[], picks: Map<number, CompleteOffer>): Plan {
  const baskets = basketsOf(picks.values());
  const subtotal = baskets.reduce((n, b) => n + b.subtotal, 0);
  const shipping = baskets.every((b) => b.shipping !== null) ? baskets.reduce((n, b) => n + b.shipping!, 0) : null;
  return { picks, baskets, subtotal, missing: volumeIds.filter((v) => !picks.has(v)), total: shipping === null ? null : subtotal + shipping };
}

function plan(volumeIds: number[], offers: CompleteOffer[]): Plan {
  const wanted = new Set(volumeIds);
  const picks = new Map<number, CompleteOffer>();
  for (const o of offers) {
    const cur = picks.get(o.volumeId);
    if (wanted.has(o.volumeId) && (!cur || o.price < cur.price)) picks.set(o.volumeId, o);
  }
  return buildPlan(volumeIds, picks);
}

/** Mağaza alt kümesi içinde kargo bedava eşiğini aşmak için tekil aktarımları dener. */
function optimizeThresholds(volumeIds: number[], basePicks: Map<number, CompleteOffer>, byVol: Map<number, CompleteOffer[]>, allowedStores: Set<number>): Plan {
  let cur = buildPlan(volumeIds, basePicks);
  if (cur.total === null) return cur;
  for (let iter = 0; iter < 4; iter++) {
    let improved = false;
    for (const b of cur.baskets) {
      if (!b.shipping) continue;
      // Bu mağazayı bedava kargo sınırına çıkarabilecek aday ciltleri en düşük farktan başlayarak dene.
      const candidates: { vId: number; offer: CompleteOffer; delta: number }[] = [];
      for (const vId of volumeIds) {
        const picked = cur.picks.get(vId);
        if (!picked || picked.storeId === b.storeId) continue;
        const alt = byVol.get(vId)?.find((o) => o.storeId === b.storeId && allowedStores.has(o.storeId));
        if (alt) candidates.push({ vId, offer: alt, delta: alt.price - picked.price });
      }
      candidates.sort((a, c) => a.delta - c.delta);
      const trial = new Map(cur.picks);
      for (const c of candidates) {
        trial.set(c.vId, c.offer);
        const next = buildPlan(volumeIds, trial);
        if (next.total !== null && next.total < cur.total!) {
          cur = next;
          improved = true;
          break;
        }
      }
      if (improved) break;
    }
    if (!improved) break;
  }
  return cur;
}

/** Kargo bedava eşikleri ve kargo ücretleri dahil en ucuz mağaza kombinasyonunu bulur. */
function optimalPlan(volumeIds: number[], offers: CompleteOffer[], fallback: Plan): Plan {
  if (!volumeIds.length) return fallback;
  const known = offers.filter((o) => o.fee !== null);
  if (!known.length) return fallback;
  const byVol = new Map<number, CompleteOffer[]>();
  const storeCount = new Map<number, number>();
  for (const o of known) {
    if (!volumeIds.includes(o.volumeId)) continue;
    const list = byVol.get(o.volumeId) ?? [];
    list.push(o);
    byVol.set(o.volumeId, list);
    storeCount.set(o.storeId, (storeCount.get(o.storeId) ?? 0) + 1);
  }
  if (volumeIds.some((v) => !byVol.has(v))) return fallback;
  for (const list of byVol.values()) list.sort((a, b) => a.price - b.price);

  // En kapsayıcı / ucuz 12 mağaza üzerinden kesin alt küme araması (2^12 = 4096).
  const stores = [...storeCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([s]) => s);
  const storeIdx = new Map(stores.map((s, i) => [s, i]));
  const volMasks = volumeIds.map((v) => {
    let m = 0;
    for (const o of byVol.get(v)!) {
      const idx = storeIdx.get(o.storeId);
      if (idx !== undefined) m |= 1 << idx;
    }
    return m;
  });
  if (volMasks.some((m) => m === 0)) return fallback;

  let winner: Plan = fallback;
  const better = (a: Plan, b: Plan) => {
    if (a.total === null) return false;
    if (b.total === null) return true;
    if (a.total !== b.total) return a.total < b.total;
    if (a.baskets.length !== b.baskets.length) return a.baskets.length < b.baskets.length;
    return a.subtotal < b.subtotal;
  };

  const limit = 1 << stores.length;
  for (let mask = 1; mask < limit; mask++) {
    let ok = true;
    for (let i = 0; i < volMasks.length; i++) {
      if ((volMasks[i] & mask) === 0) { ok = false; break; }
    }
    if (!ok) continue;
    const allowed = new Set<number>();
    for (let i = 0; i < stores.length; i++) if (mask & (1 << i)) allowed.add(stores[i]);
    const picks = new Map<number, CompleteOffer>();
    let sub = 0;
    for (const vId of volumeIds) {
      const o = byVol.get(vId)!.find((x) => allowed.has(x.storeId))!;
      picks.set(vId, o);
      sub += o.price;
    }
    // Alt sınır budaması: ürün toplamı bile mevcut en iyi kargolu toplamdan büyükse atla.
    if (winner.total !== null && sub > winner.total) continue;
    const candidate = optimizeThresholds(volumeIds, picks, byVol, allowed);
    if (better(candidate, winner)) winner = candidate;
  }
  return winner;
}

/**
 * Her cildi en ucuz mağazadan seçer (best), kargo dahil en ucuz kombinasyonu bulur (optimal)
 * ve tamamını tek mağazadan almanın en ucuz yolunu hesaplar (single).
 */
export function completeSeries(volumeIds: number[], offers: CompleteOffer[]) {
  const best = plan(volumeIds, offers);
  const available = [...best.picks.keys()];
  const optimal = optimalPlan(available, offers, best);
  const single = [...new Set(offers.map((o) => o.storeId))]
    .map((s) => plan(available, offers.filter((o) => o.storeId === s)))
    .filter((p) => available.length > 0 && p.missing.length === 0)
    .sort((a, b) => (a.total ?? a.subtotal) - (b.total ?? b.subtotal) || a.subtotal - b.subtotal)[0] ?? null;
  const shippingSaving = best.total !== null && optimal.total !== null && best.total > optimal.total ? best.total - optimal.total : 0;
  return { best, optimal, shippingSaving, single: best.baskets.length > 1 ? single : null };
}
