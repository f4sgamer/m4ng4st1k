import { unstable_cache } from "next/cache";
import { bestDiscounts, discoverCatalog, heroFeatured, newest, shelfSeries, siteStats } from "./queries";

/**
 * Herkese aynı görünen, ağır katalog sorgularının istekler arası önbelleği.
 * Ana sayfa ve katalog sayfaları her istekte bütün fiyat tablosunu taramasın; ilk bayt süresi (TTFB) düşer.
 * Fiyatlar en fazla REVALIDATE saniye gecikmeli görünür. Sonuçlar JSON'a çevrilir: yalnızca tarih nesnesi
 * içermeyen (metin/sayı) sorgular buraya alınır.
 */
const REVALIDATE = 300;
const opts = { revalidate: REVALIDATE, tags: ["katalog"] };

export const cachedSiteStats = unstable_cache(() => siteStats(), ["siteStats"], opts);
export const cachedHeroFeatured = unstable_cache((limit: number) => heroFeatured(limit), ["heroFeatured-v2"], opts);
export const cachedBestDiscounts = unstable_cache((limit: number) => bestDiscounts(limit), ["bestDiscounts-v2"], opts);
export const cachedNewest = unstable_cache((limit: number) => newest(limit), ["newest-v2"], opts);
export const cachedDiscoverCatalog = unstable_cache(() => discoverCatalog(), ["discoverCatalog"], opts);
export const cachedShelfSeries = unstable_cache(
  (publisher?: string, genre?: string) => shelfSeries(publisher, genre),
  ["shelfSeries-v2"],
  opts,
);
