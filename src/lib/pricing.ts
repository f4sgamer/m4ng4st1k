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

/**
 * Mağaza ürün adresini ortaklık (affiliate) bağlantısına çevirir.
 * Desteklenen şablon biçimleri:
 * - `?tag=mangastik-21&utm_source=mangastik` → hedef URL'ye sorgu parametresi ekler
 * - `https://partner.ornek/?u={url}` → URL kodlanmış hedefi yerleştirir
 * - `https://partner.ornek/go/{raw_url}` → ham hedefi yerleştirir
 * Yalnızca http(s) hedeflere izin verir.
 */
export function affiliateUrl(url: string, template: string | null): string | null {
  if (!/^https?:\/\//i.test(url)) return null;
  const tpl = template?.trim();
  if (!tpl) return url;

  if (tpl.startsWith("?")) {
    try {
      const parsed = new URL(url);
      const extra = new URLSearchParams(tpl.slice(1));
      extra.forEach((val, key) => {
        if (key) parsed.searchParams.set(key, val);
      });
      return /^https?:\/\//i.test(parsed.href) ? parsed.href : null;
    } catch {
      return null;
    }
  }

  let out = tpl;
  if (out.includes("{url}")) out = out.replaceAll("{url}", encodeURIComponent(url));
  if (out.includes("{raw_url}")) out = out.replaceAll("{raw_url}", url);
  return /^https?:\/\//i.test(out) ? out : null;
}
