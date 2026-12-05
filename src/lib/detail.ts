import { historyFor, offersFor, type Offer, type VolumeCard } from "@/db/queries";
import type { MarketplaceLink } from "./affiliate";
import { marketplaceLinksForVolume } from "./affiliate-server";
import type { HistoryPoint } from "./history";
import { discountPct } from "./pricing";

export type Detail = {
  v: VolumeCard; offers: (Offer & { pct: number })[];
  marketplaceLinks: MarketplaceLink[];
  stores: { id: number; name: string }[]; points: HistoryPoint[]; checked: number | null; now: number;
};

/** Kitap sayfasının bir cilt için ihtiyaç duyduğu her şey; mağaza başına en iyi tek teklif. */
export async function volumeDetail(v: VolumeCard): Promise<Detail> {
  const [all, history] = await Promise.all([offersFor(v.id), historyFor(v.id)]);
  const seen = new Set<number>();
  const offers = all.filter((o) => !seen.has(o.storeId) && seen.add(o.storeId)).map((o) => ({ ...o, pct: discountPct(o.price, o.listPrice) }));
  const hasStock = offers.some((o) => o.inStock);
  const marketplaceLinks = await marketplaceLinksForVolume({
    id: v.id,
    seriesTitle: v.seriesTitle,
    number: v.number,
    label: v.label,
    amazonAsin: v.amazonAsin ?? null,
    outOfStock: !hasStock,
  });
  const last = Math.max(0, ...all.map((o) => Number(o.lastSeen)));
  return {
    v, offers, marketplaceLinks,
    stores: [...new Map(history.map((h) => [h.storeId, { id: h.storeId, name: h.store }])).values()].sort((a, b) => a.id - b.id),
    points: history.map(({ storeId, listingId, price, inStock, at }) => ({ storeId, listingId, price, inStock, at })),
    checked: last ? last * 1000 : null, now: Date.now(),
  };
}
