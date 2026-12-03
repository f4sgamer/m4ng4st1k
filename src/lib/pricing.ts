export type ShippingRule = {
  price: number;
  listingShipping: number | null;
  storeShipping: number | null;
  freeThreshold: number | null;
};

/** Tek ürün alındığında kargo ücreti (kuruş). null: bilinmiyor. */
export function shippingFor(o: ShippingRule): number | null {
  if (o.listingShipping !== null) return o.listingShipping;
  if (o.freeThreshold !== null && o.price >= o.freeThreshold) return 0;
  return o.storeShipping;
}

export function discountPct(price: number, reference: number | null): number {
  return reference && reference > price ? Math.round((1 - price / reference) * 100) : 0;
}

/** Stoktakiler önce, sonra ürün fiyatı, eşitlikte kargolu toplam. */
export function compareOffers(
  a: { inStock: boolean; price: number; total: number | null },
  b: { inStock: boolean; price: number; total: number | null },
): number {
  return Number(b.inStock) - Number(a.inStock) || a.price - b.price || (a.total ?? a.price) - (b.total ?? b.price);
}

/** Yalnızca http(s) hedeflere izin verir. */
export function affiliateUrl(url: string, template: string | null): string | null {
  if (!/^https?:\/\//i.test(url)) return null;
  const out = template ? template.replace("{url}", () => encodeURIComponent(url)) : url;
  return /^https?:\/\//i.test(out) ? out : null;
}
