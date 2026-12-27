import { cache } from "react";
import { sql, type SQL } from "drizzle-orm";
import { rows } from "./client";
import { compareOffers, shippingFor } from "@/lib/pricing";
import type { Filters, SortKey } from "@/lib/filters";
import { fold, fuzzyScore, searchTokens, seriesMatchScore } from "@/lib/text";
import { matchCatalogSeries, type CatalogSeriesEntry } from "@/ingest/news";
import type { ShelfInsights } from "@/lib/shelf-badges";
import { communityStats } from "@/lib/community-stats";
import { sanitizeShelfPrefs, type ShelfPrefs } from "@/lib/shelf-prefs";
import type { PersonalShelfRow } from "@/lib/shelf";

export type VolumeCard = {
  id: number; slug: string; number: number; label: string | null; seriesTitle: string; seriesSlug: string;
  publisher: string; author: string | null; isbn: string | null; amazonAsin?: string | null; coverUrl: string | null; releaseDate: string | null;
  price: number | null; listPrice: number | null; store: string | null; storeSlug?: string | null; storeCount: number; prevPrice: number | null;
  /** İndirimin kıyaslandığı fiyat: mağazaların 90 gündeki kendi en yükseklerinin en düşüğü. */
  refPrice?: number | null;
  allTimeLow: number | null; low90d: number | null; isAllTimeLow: boolean; isLow90d: boolean;
  /** Gerçek fiyat takibi geçmişinde (son 24s veya 90 gün) doğrulanan düşüş yüzdesi. */
  realDropPct: number;
  /** Son 35 gün içinde yayımlanan yeni cilt mi? */
  isNew: boolean;
  /** Ön siparişe açılmış veya çıkış tarihi gelecekte mi? */
  isPreorder: boolean;
  shipTotal: number | null; oop: boolean; restocked: boolean;
  total?: number; borrowed?: boolean;
};

export const ACTIVE = sql`l.match_status IN ('auto','approved') AND st.active`;
const HAS_LISTING = sql`EXISTS (SELECT 1 FROM listings x JOIN stores sx ON sx.id = x.store_id AND sx.active WHERE x.volume_id = v.id AND x.match_status IN ('auto','approved'))`;
/** Sunucuya inmemiş kapak yalnızca next.config'te izinli sunuculardan gösterilir. */
export const COVER = sql`coalesce('/kapak/' || v.cover_file, CASE WHEN v.cover_url LIKE 'https://img.kitapyurdu.com/%' OR v.cover_url LIKE 'https://i.dr.com.tr/%' THEN v.cover_url END)`;
/** Kendi kapağı olmayan ciltte, aynı serinin numaraca en yakın kapağı gösterilir. */
const SIBLING = sql`(SELECT coalesce('/kapak/' || n.cover_file, n.cover_url) FROM volumes n WHERE n.series_id = v.series_id AND n.id <> v.id
  AND (n.cover_file IS NOT NULL OR n.cover_url LIKE 'https://img.kitapyurdu.com/%' OR n.cover_url LIKE 'https://i.dr.com.tr/%') ORDER BY abs(n.number - v.number), n.id LIMIT 1)`;
const SHIP_FEE = sql`coalesce(l.shipping_fee, CASE WHEN l.price >= st.free_shipping_threshold THEN 0 ELSE st.shipping_fee END)`;
const FREE_SHIPPING = sql`${SHIP_FEE} = 0`;

/** Fiyat takibi geçmişine dayalı gerçek indirim / OOP / yeniden stok SQL koşulları */
const IS_ALL_TIME_LOW = sql`(b.price IS NOT NULL AND hl."allTimeLow" IS NOT NULL AND hl."refAll" > b.price AND b.price <= hl."allTimeLow")`;
const IS_LOW_90D = sql`(b.price IS NOT NULL AND hl."low90d" IS NOT NULL AND hl."ref90d" > b.price AND b.price <= hl."low90d" AND NOT ${IS_ALL_TIME_LOW})`;
/**
 * Kıyas fiyatı (ref90d): her mağazanın 90 gündeki KENDİ en yüksek fiyatı alınır, bunların en düşüğü kullanılır.
 * Tüm mağazaların tek bir en yükseğiyle kıyaslamak, fiyatı hiç değişmemiş bir cildi sırf başka bir satıcı
 * pahalı (ör. ₺158 yerine ₺665) diye "%76 gerçek indirimde" gösteriyordu.
 */
const REAL_DROP_PCT = sql`CASE
  WHEN b.price IS NOT NULL AND hl."ref90d" > b.price
    THEN round((1 - b.price::numeric / hl."ref90d"::numeric) * 100)::int
  ELSE 0
END`;
const IS_NEW = sql`(v.release_date IS NOT NULL AND v.release_date <= current_date AND v.release_date >= current_date - 35 AND NOT EXISTS (SELECT 1 FROM volumes n2 WHERE n2.series_id = v.series_id AND n2.number > v.number AND n2.release_date < v.release_date))`;
/** Çıkış tarihi biliniyorsa tarih belirler; mağazadaki eski "ön sipariş" etiketi çıkmış cildi ön siparişte göstermesin. */
const IS_PREORDER = sql`(CASE WHEN v.release_date IS NOT NULL THEN v.release_date > current_date
  ELSE (v.is_preorder OR EXISTS (SELECT 1 FROM listings lp WHERE lp.volume_id = v.id AND lp.is_preorder)) END)`;
const IS_OOP = sql`(b.price IS NULL AND NOT ${IS_PREORDER} AND (hl."lastStockAt" IS NULL OR hl."lastStockAt" < now() - interval '30 days'))`;
const IS_RESTOCKED = sql`(b.price IS NOT NULL AND coalesce(hl."wasOut", false) AND NOT coalesce(hl."midStock", false) AND hl."lastStockAt" >= now() - interval '7 days')`;

/** offer: en ucuz teklifi seçerken ilanlara uygulanacak ek koşul (mağaza, kargo). prevPrice: 24 saat önceki en düşük fiyat. */
const cards = (offer: SQL = sql`true`) => sql`
  SELECT v.id, v.slug, v.number, v.label, s.title AS "seriesTitle", s.slug AS "seriesSlug", p.name AS publisher, s.author, v.isbn, v.amazon_asin AS "amazonAsin",
         coalesce(${COVER}, ${SIBLING}) AS "coverUrl", ${COVER} IS NULL AS "borrowed", v.release_date::text AS "releaseDate",
         b.price, b.list_price AS "listPrice", b.store, b."storeSlug", coalesce(c.n, 0)::int AS "storeCount", pr.price AS "prevPrice", hl."ref90d" AS "refPrice",
         hl."allTimeLow", hl."low90d", ${IS_ALL_TIME_LOW} AS "isAllTimeLow", ${IS_LOW_90D} AS "isLow90d",
         ${REAL_DROP_PCT} AS "realDropPct", ${IS_NEW} AS "isNew", ${IS_PREORDER} AS "isPreorder",
         bs.total AS "shipTotal", ${IS_OOP} AS oop, ${IS_RESTOCKED} AS restocked,
         count(*) OVER ()::int AS total
  FROM volumes v
  JOIN series s ON s.id = v.series_id
  JOIN publishers p ON p.id = s.publisher_id AND p.allowed AND ${HAS_LISTING}
  LEFT JOIN LATERAL (
    SELECT l.price, l.list_price, st.name AS store, st.slug AS "storeSlug" FROM listings l JOIN stores st ON st.id = l.store_id
    WHERE l.volume_id = v.id AND l.in_stock AND ${ACTIVE} AND ${offer} ORDER BY l.price, l.id LIMIT 1
  ) b ON true
  LEFT JOIN LATERAL (
    SELECT l.price + ${SHIP_FEE} AS total FROM listings l JOIN stores st ON st.id = l.store_id
    WHERE l.volume_id = v.id AND l.in_stock AND ${ACTIVE} AND ${offer} AND ${SHIP_FEE} IS NOT NULL
    ORDER BY (l.price + ${SHIP_FEE}), l.price, l.id LIMIT 1
  ) bs ON true
  LEFT JOIN LATERAL (
    SELECT count(DISTINCT l.store_id) AS n FROM listings l JOIN stores st ON st.id = l.store_id
    WHERE l.volume_id = v.id AND l.in_stock AND ${ACTIVE}
  ) c ON true
  LEFT JOIN LATERAL (
    SELECT min(h.price) AS price FROM listings l JOIN stores st ON st.id = l.store_id
    JOIN LATERAL (
      SELECT ph.price, ph.in_stock FROM price_history ph
      WHERE ph.listing_id = l.id AND ph.recorded_at <= now() - interval '24 hours'
      ORDER BY ph.recorded_at DESC, ph.id DESC LIMIT 1
    ) h ON h.in_stock
    WHERE l.volume_id = v.id AND ${ACTIVE}
  ) pr ON true
  LEFT JOIN LATERAL (
    SELECT min(x.low) AS "allTimeLow", min(x.top) AS "refAll", min(x.low90) AS "low90d", min(greatest(x.top90, x.before90)) AS "ref90d",
           max(x.last_stock) AS "lastStockAt", bool_or(x.was_out) AS "wasOut", bool_or(x.mid_stock) AS "midStock"
    FROM (
      SELECT min(ph.price) FILTER (WHERE ph.in_stock) AS low,
             max(ph.price) FILTER (WHERE ph.in_stock) AS top,
             min(ph.price) FILTER (WHERE ph.in_stock AND ph.recorded_at >= now() - interval '90 days') AS low90,
             max(ph.price) FILTER (WHERE ph.in_stock AND ph.recorded_at >= now() - interval '90 days') AS top90,
             -- Geçmişe yalnızca değişim yazılır: pencere açıldığında geçerli olan fiyat, pencereden önceki son kayıttır.
             (array_agg(ph.price ORDER BY ph.recorded_at DESC, ph.id DESC) FILTER (WHERE ph.in_stock AND ph.recorded_at < now() - interval '90 days'))[1] AS before90,
             max(ph.recorded_at) FILTER (WHERE ph.in_stock) AS last_stock,
             bool_or(NOT ph.in_stock AND ph.recorded_at <= now() - interval '14 days') AS was_out,
             bool_or(ph.in_stock AND ph.recorded_at BETWEEN now() - interval '25 days' AND now() - interval '7 days') AS mid_stock
      FROM listings l JOIN stores st ON st.id = l.store_id JOIN price_history ph ON ph.listing_id = l.id
      WHERE l.volume_id = v.id AND ${ACTIVE}
      GROUP BY l.id
    ) x
  ) hl ON true`;

const ORDER: Record<SortKey, SQL> = {
  populer: sql`s.popularity DESC, s.id, v.number`,
  ucuz: sql`b.price ASC NULLS LAST, v.id`,
  kargolu: sql`coalesce(bs.total, b.price) ASC NULLS LAST, v.id`,
  indirim: sql`greatest(${REAL_DROP_PCT}, coalesce(round((1 - b.price::numeric / nullif(b.list_price, 0)::numeric) * 100)::int, 0)) DESC, s.popularity DESC, v.id`,
  yeni: sql`v.release_date DESC NULLS LAST, v.id`,
};

export const PAGE_SIZE = 24;
const inList = (xs: string[]) => sql.join(xs.map((x) => sql`${x}`), sql`, `);

function buildFilterConds(f: Filters, tokens: string[]): { conds: SQL[]; offer: SQL[] } {
  const conds: SQL[] = tokens.map((t) =>
    /^\d+$/.test(t)
      ? sql`(' ' || v.search_text || ' ') LIKE ${`% ${t} %`}`
      : sql`v.search_text LIKE ${`%${t}%`}`);
  const offer: SQL[] = [sql`true`];
  if (f.magaza.length) offer.push(sql`st.slug IN (${inList(f.magaza)})`);
  if (f.kargo) offer.push(FREE_SHIPPING);
  if (f.yayinevi.length) conds.push(sql`p.slug IN (${inList(f.yayinevi)})`);
  if (f.tur.length) conds.push(sql`EXISTS (SELECT 1 FROM series_genres sg JOIN genres g ON g.id = sg.genre_id WHERE sg.series_id = s.id AND g.slug IN (${inList(f.tur)}))`);
  if (f.bitti) conds.push(sql`s.status = 'completed'`);
  if (f.min !== null) conds.push(sql`b.price >= ${f.min * 100}`);
  if (f.max !== null) conds.push(sql`b.price <= ${f.max * 100}`);
  if (f.dip) conds.push(sql`(${REAL_DROP_PCT} >= 5)`);
  if (f.yenistok) conds.push(IS_RESTOCKED);
  if (f.stok || f.kargo || f.magaza.length || f.dip || f.yenistok) conds.push(sql`b.price IS NOT NULL`);
  return { conds, offer };
}

/** Yazım hatası toleranslı seri eşleştirme (örn. "bersek" → "Berserk", "jujitsu" → "Jujutsu Kaisen"). */
async function fuzzyMatchSeries(rawQuery: string): Promise<{ ids: number[]; bestTitle: string | null; numToken: number | null }> {
  const tokens = searchTokens(rawQuery);
  const numTok = tokens.find((t) => /^\d{1,3}$/.test(t));
  const textPart = tokens.filter((t) => !/^\d{1,3}$/.test(t)).join(" ");
  if (textPart.length < 3) return { ids: [], bestTitle: null, numToken: null };
  const all = await rows<{ id: number; title: string; author: string | null; aliases: string[] }>(sql`
    SELECT s.id, s.title, s.author, s.aliases FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed`);
  const scored = all
    .map((s) => {
      const score = seriesMatchScore(textPart, s.title, s.aliases ?? [], s.author);
      return { id: s.id, title: s.title, score };
    })
    .filter((x) => x.score >= 0.56)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
  return { ids: scored.map((x) => x.id), bestTitle: scored[0]?.title ?? null, numToken: numTok ? Number(numTok) : null };
}

export async function listVolumes(f: Filters): Promise<{ items: VolumeCard[]; total: number; didYouMean?: string }> {
  const { conds, offer } = buildFilterConds(f, searchTokens(f.q));
  const where = conds.length ? sql`WHERE ${sql.join(conds, sql` AND `)}` : sql``;
  const items = await rows<VolumeCard>(sql`${cards(sql.join(offer, sql` AND `))} ${where}
    ORDER BY ${ORDER[f.sort]} LIMIT ${PAGE_SIZE} OFFSET ${(f.page - 1) * PAGE_SIZE}`);
  if (items.length || !f.q) return { items, total: items[0]?.total ?? 0 };

  // Yazım hatası yedek araması
  const fuzzy = await fuzzyMatchSeries(f.q);
  if (!fuzzy.ids.length) return { items: [], total: 0 };
  const fb = buildFilterConds(f, []);
  fb.conds.push(sql`s.id IN (${sql.join(fuzzy.ids.map((x) => sql`${x}`), sql`, `)})`);
  if (fuzzy.numToken !== null) fb.conds.push(sql`v.number = ${fuzzy.numToken}`);
  const fbWhere = sql`WHERE ${sql.join(fb.conds, sql` AND `)}`;
  const fbItems = await rows<VolumeCard>(sql`${cards(sql.join(fb.offer, sql` AND `))} ${fbWhere}
    ORDER BY ${ORDER[f.sort]} LIMIT ${PAGE_SIZE} OFFSET ${(f.page - 1) * PAGE_SIZE}`);
  return { items: fbItems, total: fbItems[0]?.total ?? 0, didYouMean: fbItems.length ? fuzzy.bestTitle ?? undefined : undefined };
}

export type Option = { slug: string; name: string; n: number };
export async function filterOptions() {
  const [yayinevi, tur, magaza, [kargo]] = await Promise.all([
    rows<Option>(sql`SELECT p.slug, p.name, count(*)::int AS n FROM publishers p JOIN series s ON s.publisher_id = p.id JOIN volumes v ON v.series_id = s.id
      WHERE p.allowed AND ${HAS_LISTING} GROUP BY p.id ORDER BY n DESC`),
    rows<Option>(sql`SELECT g.slug, g.name, count(*)::int AS n FROM genres g JOIN series_genres sg ON sg.genre_id = g.id JOIN series s ON s.id = sg.series_id
      JOIN publishers p ON p.id = s.publisher_id AND p.allowed JOIN volumes v ON v.series_id = s.id WHERE ${HAS_LISTING} GROUP BY g.id ORDER BY n DESC`),
    rows<Option>(sql`SELECT st.slug, st.name, count(DISTINCT l.volume_id)::int AS n FROM stores st JOIN listings l ON l.store_id = st.id
      WHERE ${ACTIVE} AND l.in_stock GROUP BY st.id ORDER BY st.id`),
    rows<{ any: boolean }>(sql`SELECT EXISTS (SELECT 1 FROM listings l JOIN stores st ON st.id = l.store_id WHERE ${ACTIVE} AND l.in_stock AND ${FREE_SHIPPING}) AS any`),
  ]);
  return { yayinevi, tur, magaza, kargo: kargo.any };
}

export const topDrops = (limit: number) => rows<VolumeCard>(sql`
  ${cards()} WHERE b.price < pr.price ORDER BY b.price::float / pr.price, v.id LIMIT ${limit}`);

/** Fiyat geçmişiyle doğrulanmış gerçek indirimler (sahte etiket indirimi yerine takip edilen düşüşler). */
export const realDrops = (limit: number) => rows<VolumeCard>(sql`
  ${cards()} WHERE ${REAL_DROP_PCT} >= 5
  ORDER BY ${REAL_DROP_PCT} DESC, s.popularity DESC, v.id LIMIT ${limit}`);

/** İstek listelerindeki stoklu ciltlerin güncel en düşük fiyatı ve gerçek indirim yüzdesi (e-posta bildirimi için). */
export const wishlistPrices = () => rows<VolumeCard>(sql`
  ${cards()} WHERE b.price IS NOT NULL AND v.id IN (SELECT volume_id FROM wishlist_items)`);

export const allTimeLows = (limit: number) => realDrops(limit);

export const recentlyRestocked = (limit: number) => rows<VolumeCard>(sql`
  ${cards()} WHERE ${IS_RESTOCKED} ORDER BY hl."lastStockAt" DESC, s.popularity DESC, v.id LIMIT ${limit}`);

export const newest = (limit: number) => rows<VolumeCard>(sql`
  ${cards()} WHERE v.release_date <= current_date
  -- Sonraki cildi daha önce çıkmışsa bu yeni cilt değil, yeniden baskıdır.
  AND NOT EXISTS (SELECT 1 FROM volumes n WHERE n.series_id = v.series_id AND n.number > v.number AND n.release_date < v.release_date)
  ORDER BY v.release_date DESC, v.id LIMIT ${limit}`);

/** Ön siparişe açılan veya çıkış tarihi gelecekte olan mangalar. */
export const preorderVolumes = (limit = 24) => rows<VolumeCard>(sql`
  ${cards()} WHERE ${IS_PREORDER}
  ORDER BY v.release_date ASC NULLS LAST, v.id DESC LIMIT ${limit}`);

export type SiteStats = { series: number; stores: number };
/** Ana sayfa üst başlığındaki canlı seri ve aktif mağaza sayıları. */
export const siteStats = cache(async (): Promise<SiteStats> => {
  const [row] = await rows<SiteStats>(sql`
    SELECT
      (SELECT count(DISTINCT s.id)::int FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed JOIN volumes v ON v.series_id = s.id AND ${HAS_LISTING}) AS series,
      (SELECT count(*)::int FROM stores WHERE active) AS stores`);
  return row ?? { series: 0, stores: 0 };
});

/** Ana sayfa kapak panelleri için farklı popüler serilerden stoktaki güncel ciltler. */
export const heroFeatured = async (limit = 5): Promise<VolumeCard[]> => {
  // Her seriden yalnızca en güncel stoktaki cilt aday olur; aksi halde çok ciltli tek bir seri
  // (ör. Blue Lock) aday listesini doldurup kapakta aynı serinin 4-5 cildini gösteriyordu.
  const list = await rows<VolumeCard>(sql`
    ${cards()} WHERE b.price IS NOT NULL AND v.id IN (
      SELECT DISTINCT ON (v.series_id) v.id FROM volumes v
      JOIN listings l ON l.volume_id = v.id AND l.in_stock JOIN stores st ON st.id = l.store_id
      WHERE ${ACTIVE}
      ORDER BY v.series_id, (${COVER} IS NOT NULL) DESC, v.release_date DESC NULLS LAST, v.number DESC
    )
    ORDER BY (${COVER} IS NOT NULL) DESC, s.popularity DESC, v.release_date DESC NULLS LAST, v.number DESC
    LIMIT ${limit * 3}`);
  const picked: VolumeCard[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (seen.has(item.seriesSlug)) continue;
    seen.add(item.seriesSlug);
    picked.push(item);
    if (picked.length >= limit) return picked;
  }
  for (const item of list) {
    if (picked.some((p) => p.id === item.id)) continue;
    picked.push(item);
    if (picked.length >= limit) break;
  }
  return picked;
};

/** Liste veya geçmiş fiyatının belirgin biçimde altındaki en iyi indirimler (farklı serilere öncelik verir). */
export const bestDiscounts = async (limit = 7): Promise<VolumeCard[]> => {
  const list = await rows<VolumeCard>(sql`
    ${cards()} WHERE b.price IS NOT NULL AND (${REAL_DROP_PCT} >= 5 OR (b.list_price IS NOT NULL AND b.list_price > b.price))
    ORDER BY greatest(${REAL_DROP_PCT}, coalesce(round((1 - b.price::numeric / nullif(b.list_price, 0)::numeric) * 100)::int, 0)) DESC, s.popularity DESC, v.id
    LIMIT ${limit * 6}`);
  const picked: VolumeCard[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (seen.has(item.seriesSlug)) continue;
    seen.add(item.seriesSlug);
    picked.push(item);
    if (picked.length >= limit) return picked;
  }
  for (const item of list) {
    if (picked.some((p) => p.id === item.id)) continue;
    picked.push(item);
    if (picked.length >= limit) break;
  }
  return picked;
};

/** Şu an stokta olan en ucuz ciltler (ön sipariş hariç; önce her seriden bir cilt). */
export const cheapestVolumes = async (limit = 24): Promise<VolumeCard[]> => {
  const list = await rows<VolumeCard>(sql`
    ${cards()} WHERE b.price IS NOT NULL AND NOT ${IS_PREORDER}
    ORDER BY b.price ASC, s.popularity DESC, v.id
    LIMIT ${limit * 8}`);
  const picked: VolumeCard[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (seen.has(item.seriesSlug)) continue;
    seen.add(item.seriesSlug);
    picked.push(item);
    if (picked.length >= limit) break;
  }
  return picked;
};

/** En ucuz teklifi verilen mağazada olan ciltler (popülerliğe göre). */
export const storeBestVolumes = (storeSlug: string, limit = 24) => rows<VolumeCard>(sql`
  ${cards()} WHERE b."storeSlug" = ${storeSlug} AND NOT ${IS_PREORDER}
  ORDER BY s.popularity DESC, v.number, v.id LIMIT ${limit}`);

/** Stoktaki ciltler popülerliğe göre, her seriden en fazla `per` cilt (fiyat sınırları kuruş). */
export async function popularInStock(opts: { min?: number; max?: number; limit?: number; per?: number } = {}): Promise<VolumeCard[]> {
  const { min, max, limit = 24, per = 1 } = opts;
  const list = await rows<VolumeCard>(sql`
    ${cards()} WHERE b.price IS NOT NULL AND NOT ${IS_PREORDER}
    ${min != null ? sql`AND b.price >= ${min}` : sql``} ${max != null ? sql`AND b.price < ${max}` : sql``}
    ORDER BY s.popularity DESC, v.number, v.id LIMIT 1500`);
  const n = new Map<string, number>();
  const out: VolumeCard[] = [];
  for (const v of list) {
    const c = n.get(v.seriesSlug) ?? 0;
    if (c >= per) continue;
    n.set(v.seriesSlug, c + 1);
    out.push(v);
    if (out.length >= limit) break;
  }
  return out;
}

export type PriceBandCounts = { le150: number; b150: number; b200: number; gt250: number };
/** Stoktaki ciltlerin en ucuz fiyatlarına göre fiyat aralığı sayıları. */
export const priceBandCounts = async (): Promise<PriceBandCounts> => (await rows<PriceBandCounts>(sql`
  SELECT count(*) FILTER (WHERE x.p < 15000)::int AS le150,
         count(*) FILTER (WHERE x.p >= 15000 AND x.p < 20000)::int AS b150,
         count(*) FILTER (WHERE x.p >= 20000 AND x.p < 25000)::int AS b200,
         count(*) FILTER (WHERE x.p >= 25000)::int AS gt250
  FROM (
    SELECT min(l.price) AS p FROM listings l JOIN stores st ON st.id = l.store_id
    JOIN volumes v ON v.id = l.volume_id JOIN series s ON s.id = v.series_id JOIN publishers p ON p.id = s.publisher_id AND p.allowed
    WHERE l.in_stock AND ${ACTIVE} GROUP BY l.volume_id
  ) x`))[0] ?? { le150: 0, b150: 0, b200: 0, gt250: 0 };

/** Popüler serilerin stoktaki 1. ciltleri. */
export const firstVolumes = (limit = 24) => rows<VolumeCard>(sql`
  ${cards()} WHERE v.number = 1 AND b.price IS NOT NULL ORDER BY s.popularity DESC, v.id LIMIT ${limit}`);

export type AnimeResume = { slug: string; title: string; publisher: string; resume: number; note: string | null; volumeSlug: string | null; price: number | null };
/** Animesi olan ve mangaya hangi ciltten devam edileceği bilinen seriler. */
export const animeResumeSeries = (limit = 60) => rows<AnimeResume>(sql`
  SELECT s.slug, s.title, p.name AS publisher, s.anime_resume_volume AS resume, s.anime_note AS note,
    (SELECT v.slug FROM volumes v WHERE v.series_id = s.id AND v.number = s.anime_resume_volume ORDER BY v.id LIMIT 1) AS "volumeSlug",
    (SELECT min(l.price) FROM volumes v JOIN listings l ON l.volume_id = v.id JOIN stores st ON st.id = l.store_id
      WHERE v.series_id = s.id AND v.number = s.anime_resume_volume AND l.in_stock AND ${ACTIVE}) AS price
  FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed
  WHERE s.anime_resume_volume IS NOT NULL AND EXISTS (SELECT 1 FROM volumes v WHERE v.series_id = s.id AND ${HAS_LISTING})
  ORDER BY s.popularity DESC, s.id LIMIT ${limit}`);

export type StoreCheapestShare = { store: string; slug: string; wins: number; offers: number };
/** Her kitapçının kaç ciltte en ucuz teklifi verdiği (stoktaki ciltler üzerinden). */
export const storeCheapestShare = () => rows<StoreCheapestShare>(sql`
  WITH inst AS (
    SELECT l.volume_id, l.store_id, l.price, l.id FROM listings l JOIN stores st ON st.id = l.store_id
    JOIN volumes v ON v.id = l.volume_id JOIN series s ON s.id = v.series_id JOIN publishers p ON p.id = s.publisher_id AND p.allowed
    WHERE l.in_stock AND ${ACTIVE}
  ), best AS (
    SELECT DISTINCT ON (volume_id) volume_id, store_id FROM inst ORDER BY volume_id, price, id
  )
  SELECT st.name AS store, st.slug, coalesce(w.n, 0)::int AS wins, o.n::int AS offers
  FROM (SELECT store_id, count(*) AS n FROM inst GROUP BY store_id) o
  JOIN stores st ON st.id = o.store_id
  LEFT JOIN (SELECT store_id, count(*) AS n FROM best GROUP BY store_id) w ON w.store_id = o.store_id
  ORDER BY wins DESC, offers DESC`);

export type StoreProfile = {
  shippingFee: number | null; freeFrom: number | null; avgPrice: number | null; avgDiscount: number | null;
  /** Yalnızca bu mağazada stokta olan cilt sayısı */
  exclusive: number;
  /** Başka mağazada da satılan ciltler ve bunların diğer mağazaların ortalamasına göre yüzde farkı */
  shared: number; diffPct: number | null;
  publishers: { name: string; offers: number; wins: number; avg: number }[];
};
/** Bir kitapçının manga stokunun özeti: kargo, indirim, piyasaya göre fark ve yayınevi dağılımı. */
export async function storeProfile(slug: string): Promise<StoreProfile | null> {
  const [r] = await rows<StoreProfile>(sql`
    WITH inst AS (
      SELECT l.volume_id, st.slug, p.name AS pub, min(l.price) AS price, max(l.list_price) AS list_price
      FROM listings l JOIN stores st ON st.id = l.store_id JOIN volumes v ON v.id = l.volume_id
      JOIN series s ON s.id = v.series_id JOIN publishers p ON p.id = s.publisher_id AND p.allowed
      WHERE l.in_stock AND ${ACTIVE} GROUP BY l.volume_id, st.slug, p.name
    ), me AS (
      SELECT i.*, o.n, o.avg AS others, o.low FROM inst i
      LEFT JOIN LATERAL (SELECT count(*) AS n, avg(x.price) AS avg, min(x.price) AS low FROM inst x WHERE x.volume_id = i.volume_id AND x.slug <> i.slug) o ON true
      WHERE i.slug = ${slug}
    )
    SELECT st.shipping_fee AS "shippingFee", st.free_shipping_threshold AS "freeFrom",
      (SELECT round(avg(price))::int FROM me) AS "avgPrice",
      (SELECT round(avg(100.0 * (list_price - price) / list_price))::int FROM me WHERE list_price > price) AS "avgDiscount",
      (SELECT count(*)::int FROM me WHERE n = 0) AS exclusive,
      (SELECT count(*)::int FROM me WHERE n > 0) AS shared,
      (SELECT round(avg(100.0 * (price - others) / others), 1)::float FROM me WHERE n > 0) AS "diffPct",
      coalesce((SELECT json_agg(t) FROM (
        SELECT pub AS name, count(*)::int AS offers, (count(*) FILTER (WHERE low IS NULL OR price <= low))::int AS wins, round(avg(price))::int AS avg
        FROM me GROUP BY pub ORDER BY count(*) DESC, pub LIMIT 12) t), '[]'::json) AS publishers
    FROM stores st WHERE st.slug = ${slug} AND st.active`);
  return r ?? null;
}

export type SeriesCard = { slug: string; title: string; coverUrl: string | null; publisher: string; volumes: number; minPrice: number | null };
export const popularSeries = (limit: number) => rows<SeriesCard>(sql`
  SELECT s.slug, s.title, p.name AS publisher, count(DISTINCT v.id)::int AS volumes,
         (array_agg(${COVER} ORDER BY v.number) FILTER (WHERE ${COVER} IS NOT NULL))[1] AS "coverUrl",
         min(l.price) FILTER (WHERE l.in_stock AND ${ACTIVE}) AS "minPrice"
  FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed
  JOIN volumes v ON v.series_id = s.id
  JOIN listings l ON l.volume_id = v.id JOIN stores st ON st.id = l.store_id
  GROUP BY s.id, p.name ORDER BY s.popularity DESC, s.id LIMIT ${limit}`);

export type ShelfSeries = {
  id: number; slug: string; title: string; author: string | null; publisher: string; publisherSlug: string; shelf: string; description: string | null; completed: boolean;
  volumes: number; first: string; coverUrl: string | null; tone: string | null; minPrice: number | null; searchText: string;
  genres?: string[];
};
/** Kitaplıktaki tüm seriler; kapak ilk ciltten gelir. */
export const shelfSeries = (publisher?: string, genre?: string) => rows<ShelfSeries>(sql`
  SELECT s.id, s.slug, s.title, s.author, p.name AS publisher, p.slug AS "publisherSlug", coalesce(s.shelf, 'Diğer') AS shelf, s.description, s.status = 'completed' AS completed,
    count(v.id)::int AS volumes,
    (array_agg(v.slug ORDER BY v.number))[1] AS first,
    (array_agg(${COVER} ORDER BY v.number) FILTER (WHERE ${COVER} IS NOT NULL))[1] AS "coverUrl",
    (array_agg(v.tone ORDER BY v.number) FILTER (WHERE v.tone IS NOT NULL))[1] AS tone,
    min(m.price) AS "minPrice", (array_agg(v.search_text))[1] AS "searchText",
    coalesce((SELECT json_agg(g.name ORDER BY g.name) FROM series_genres sg JOIN genres g ON g.id = sg.genre_id WHERE sg.series_id = s.id), '[]'::json) AS genres
    FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed
  JOIN volumes v ON v.series_id = s.id AND ${HAS_LISTING}
  LEFT JOIN LATERAL (SELECT min(l.price) AS price FROM listings l JOIN stores st ON st.id = l.store_id WHERE l.volume_id = v.id AND l.in_stock AND ${ACTIVE}) m ON true
  ${publisher ? sql`WHERE p.slug = ${publisher}` : genre ? sql`WHERE EXISTS (SELECT 1 FROM series_genres sg JOIN genres g ON g.id = sg.genre_id WHERE sg.series_id = s.id AND g.slug = ${genre})` : sql``}
  GROUP BY s.id, p.name, p.slug`);

export type GenreCard = { slug: string; name: string; series: number };
/** Canlı serisi olan türler (tür açılış sayfaları ve site haritası için). */
export const listGenres = cache(() => rows<GenreCard>(sql`
  SELECT g.slug, g.name, count(DISTINCT s.id)::int AS series
  FROM genres g JOIN series_genres sg ON sg.genre_id = g.id JOIN series s ON s.id = sg.series_id
  JOIN publishers p ON p.id = s.publisher_id AND p.allowed
  WHERE EXISTS (SELECT 1 FROM volumes v WHERE v.series_id = s.id AND ${HAS_LISTING})
  GROUP BY g.id ORDER BY count(DISTINCT s.id) DESC, g.name`));

/** Aynı türleri paylaşan, popüler benzer seriler (iç bağlantı ve "benzer mangalar" bölümü). */
export const relatedSeries = (seriesId: number, limit = 8) => rows<SeriesCard>(sql`
  SELECT s.slug, s.title, p.name AS publisher, count(DISTINCT v.id)::int AS volumes,
         (array_agg(${COVER} ORDER BY v.number) FILTER (WHERE ${COVER} IS NOT NULL))[1] AS "coverUrl",
         min(l.price) FILTER (WHERE l.in_stock AND ${ACTIVE}) AS "minPrice"
  FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed
  JOIN volumes v ON v.series_id = s.id
  JOIN listings l ON l.volume_id = v.id JOIN stores st ON st.id = l.store_id
  WHERE s.id <> ${seriesId}
  GROUP BY s.id, p.name
  ORDER BY (SELECT count(*) FROM series_genres a JOIN series_genres b ON b.genre_id = a.genre_id
            WHERE a.series_id = s.id AND b.series_id = ${seriesId}) DESC, s.popularity DESC, s.id
  LIMIT ${limit}`);

export type PublisherCard = { slug: string; name: string; series: number; volumes: number; minPrice: number | null; covers: string[] };
/** Yayınevleri ve vitrinlerindeki en popüler serilerin kapakları */
export const listPublishers = cache(() => rows<PublisherCard>(sql`
  SELECT x.slug, x.name, count(*)::int AS series, sum(x.volumes)::int AS volumes, min(x.price) AS "minPrice",
    coalesce((array_agg(x.cover ORDER BY x.popularity DESC) FILTER (WHERE x.cover IS NOT NULL))[1:5], '{}') AS covers
  FROM (
    SELECT p.slug, p.name, s.id, s.popularity, count(v.id) AS volumes,
      (array_agg(${COVER} ORDER BY v.number) FILTER (WHERE ${COVER} IS NOT NULL))[1] AS cover,
      min((SELECT min(l.price) FROM listings l JOIN stores st ON st.id = l.store_id WHERE l.volume_id = v.id AND l.in_stock AND ${ACTIVE})) AS price
    FROM publishers p JOIN series s ON s.publisher_id = p.id AND p.allowed JOIN volumes v ON v.series_id = s.id AND ${HAS_LISTING}
    GROUP BY p.slug, p.name, s.id
  ) x GROUP BY x.slug, x.name ORDER BY sum(x.volumes) DESC, x.name`));

export const getVolume = cache(async (slug: string) =>
  (await rows<VolumeCard>(sql`${cards()} WHERE v.slug = ${slug}`))[0] ?? null);

export const getVolumeByIsbn = async (isbn: string) =>
  (await rows<VolumeCard>(sql`${cards()} WHERE v.isbn = ${isbn} OR EXISTS (SELECT 1 FROM listings lx WHERE lx.volume_id = v.id AND lx.isbn = ${isbn}) LIMIT 1`))[0] ?? null;

export const seriesVolumes = cache((seriesSlug: string) => rows<VolumeCard>(sql`
  ${cards()} WHERE s.slug = ${seriesSlug} ORDER BY v.number, v.id`));

export type SeriesInfo = {
  id: number; slug: string; title: string; author: string | null; publisher: string; publisherSlug: string;
  status: string; shelf: string | null; description: string | null; genres: string[];
  jpStatus: string | null; jpVolumes: number | null; animeNote: string | null; animeResumeVolume: number | null;
  aliases: string[]; genreLinks: { slug: string; name: string }[];
};
export const getSeries = cache(async (slug: string) => (await rows<SeriesInfo>(sql`
  SELECT s.id, s.slug, s.title, s.author, p.name AS publisher, p.slug AS "publisherSlug", s.status::text AS status, s.shelf, s.description,
    s.jp_status::text AS "jpStatus", s.jp_volumes AS "jpVolumes", s.anime_note AS "animeNote", s.anime_resume_volume AS "animeResumeVolume",
    coalesce((SELECT json_agg(g.name ORDER BY g.name) FROM series_genres sg JOIN genres g ON g.id = sg.genre_id WHERE sg.series_id = s.id), '[]'::json) AS genres,
    coalesce((SELECT json_agg(json_build_object('slug', g.slug, 'name', g.name) ORDER BY g.name) FROM series_genres sg JOIN genres g ON g.id = sg.genre_id WHERE sg.series_id = s.id), '[]'::json) AS "genreLinks",
    coalesce(array_to_json(s.aliases), '[]'::json) AS aliases
  FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed
  WHERE s.slug = ${slug} AND EXISTS (SELECT 1 FROM volumes v WHERE v.series_id = s.id AND ${HAS_LISTING})`))[0] ?? null);

export type SeriesOffer = {
  listingId: number; volumeId: number; storeId: number; store: string; storeSlug: string;
  price: number; fee: number | null; freeThreshold: number | null;
};
export const seriesOffers = (seriesId: number) => rows<SeriesOffer>(sql`
  SELECT DISTINCT ON (l.volume_id, l.store_id) l.id AS "listingId", l.volume_id AS "volumeId", st.id AS "storeId",
         st.name AS store, st.slug AS "storeSlug", l.price,
         st.shipping_fee AS fee, st.free_shipping_threshold AS "freeThreshold"
  FROM listings l JOIN stores st ON st.id = l.store_id JOIN volumes v ON v.id = l.volume_id
  WHERE v.series_id = ${seriesId} AND l.in_stock AND ${ACTIVE} ORDER BY l.volume_id, l.store_id, l.price`);

export type Offer = {
  id: number; storeId: number; store: string; storeSlug: string; price: number; listPrice: number | null; inStock: boolean;
  isPreorder?: boolean;
  shipping: number | null; total: number | null; freeThreshold: number | null; lastSeen: string; sponsored?: boolean;
};
export async function offersFor(volumeId: number): Promise<Offer[]> {
  const raw = await rows<Omit<Offer, "shipping" | "total"> & { listingShipping: number | null; storeShipping: number | null }>(sql`
    SELECT l.id, st.id AS "storeId", st.name AS store, st.slug AS "storeSlug", l.price, l.list_price AS "listPrice", l.in_stock AS "inStock",
           l.is_preorder AS "isPreorder",
           l.shipping_fee AS "listingShipping", st.shipping_fee AS "storeShipping",
           st.free_shipping_threshold AS "freeThreshold",
           extract(epoch FROM l.last_seen_at)::text AS "lastSeen",
           EXISTS (SELECT 1 FROM sponsored_slots sp WHERE sp.store_id = st.id AND sp.active AND sp.placement IN ('volume','all') AND now() BETWEEN sp.starts_at AND sp.ends_at) AS sponsored
    FROM listings l JOIN stores st ON st.id = l.store_id WHERE l.volume_id = ${volumeId} AND ${ACTIVE}`);
  return raw
    .map((o) => { const shipping = shippingFor(o); return { ...o, shipping, total: shipping === null ? null : o.price + shipping }; })
    .sort(compareOffers);
}

export type HistoryRow = { storeId: number; store: string; listingId: number; price: number; inStock: boolean; at: number };
/** Son 90 günün kayıtları + her ilanın pencere öncesindeki son kaydı. */
export const historyFor = (volumeId: number) => rows<HistoryRow>(sql`
  SELECT st.id AS "storeId", st.name AS store, l.id AS "listingId", h.price, h.in_stock AS "inStock",
         (extract(epoch FROM h.recorded_at) * 1000)::float8 AS at
  FROM listings l JOIN stores st ON st.id = l.store_id JOIN price_history h ON h.listing_id = l.id
  WHERE l.volume_id = ${volumeId} AND ${ACTIVE} AND h.recorded_at >= coalesce(
    (SELECT max(o.recorded_at) FROM price_history o WHERE o.listing_id = l.id AND o.recorded_at < now() - interval '90 days'),
    now() - interval '90 days')
  ORDER BY h.recorded_at, h.id`);

/** Çıkış takvimi: belirtilen yıl-aydaki tüm ciltler (veya kullanıcının takip ettiği seriler). */
export type CalendarItem = VolumeCard & { upcoming: boolean; followed: boolean };
export async function calendarVolumes(year: number, month: number, userId?: string | null, onlyMine = false): Promise<CalendarItem[]> {
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const nextMonth = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const mineExpr = userId
    ? sql`(s.id IN (SELECT f.series_id FROM favorites f WHERE f.user_id = ${userId} UNION SELECT v2.series_id FROM collection_items c2 JOIN volumes v2 ON v2.id = c2.volume_id WHERE c2.user_id = ${userId}))`
    : sql`false`;
  return rows<CalendarItem>(sql`
    SELECT c.*, (c."releaseDate" > current_date::text OR c."isPreorder") AS upcoming, ${mineExpr} AS followed
    FROM (${cards()} WHERE v.release_date >= ${start}::date AND v.release_date < ${nextMonth}::date) c
    JOIN series s ON s.slug = c."seriesSlug"
    ${onlyMine && userId ? sql`WHERE ${mineExpr}` : sql``}
    ORDER BY c."releaseDate" ASC, c."seriesTitle", c.number`);
}

/** Seçili ayın etrafındaki 7 aylık pencerede her ayda kaç cilt çıkışı olduğunu döner. */
export async function calendarMonthCounts(year: number, month: number): Promise<Record<string, number>> {
  const fromDt = new Date(Date.UTC(year, month - 4, 1));
  const toDt = new Date(Date.UTC(year, month + 3, 1));
  const start = fromDt.toISOString().slice(0, 10);
  const end = toDt.toISOString().slice(0, 10);
  const list = await rows<{ ym: string; n: number }>(sql`
    SELECT to_char(v.release_date, 'YYYY-MM') AS ym, count(*)::int AS n
    FROM volumes v
    JOIN series s ON s.id = v.series_id
    JOIN publishers p ON p.id = s.publisher_id AND p.allowed
    WHERE v.release_date >= ${start}::date AND v.release_date < ${end}::date AND ${HAS_LISTING}
    GROUP BY 1`);
  return Object.fromEntries(list.map((r) => [r.ym, r.n]));
}

/** Keşfet & Öneri Asistanı için zengin canlı seri kataloğu (her mağaza taramasında otomatik güncellenir). */
export type CuratedSeries = {
  id: number; slug: string; title: string; publisher: string; author: string | null; volumes: number;
  inStockCount: number; totalCost: number; avgPrice: number; minPrice: number | null;
  coverUrl: string | null; completed: boolean; genres: string[]; popularity: number;
  description: string | null; jpVolumes: number | null; jpStatus: string | null;
  latestAt: string | null;
};
export async function discoverCatalog(): Promise<CuratedSeries[]> {
  return rows<CuratedSeries>(sql`
    SELECT x.id, x.slug, x.title, x.publisher, x.author, x.volumes, x."inStockCount", x."totalCost",
           round(x."totalCost"::numeric / nullif(x."inStockCount", 0))::int AS "avgPrice",
           x."minPrice", x."coverUrl", x.completed, x.genres, x.popularity, x.description,
           x."jpVolumes", x."jpStatus", x."latestAt"
    FROM (
      SELECT s.id, s.slug, s.title, p.name AS publisher, s.author, s.status = 'completed' AS completed,
             s.popularity, s.description, s.jp_volumes AS "jpVolumes", s.jp_status::text AS "jpStatus",
             count(v.id)::int AS volumes,
             count(b.price)::int AS "inStockCount",
             coalesce(sum(b.price), 0)::int AS "totalCost",
             min(b.price) AS "minPrice",
             max(coalesce(v.release_date::text, v.created_at::date::text)) AS "latestAt",
             (array_agg(${COVER} ORDER BY v.number) FILTER (WHERE ${COVER} IS NOT NULL))[1] AS "coverUrl",
             coalesce((SELECT json_agg(g.name ORDER BY g.name) FROM series_genres sg JOIN genres g ON g.id = sg.genre_id WHERE sg.series_id = s.id), '[]'::json) AS genres
      FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed
      JOIN volumes v ON v.series_id = s.id AND ${HAS_LISTING}
      LEFT JOIN LATERAL (
        SELECT min(l.price) AS price FROM listings l JOIN stores st ON st.id = l.store_id
        WHERE l.volume_id = v.id AND l.in_stock AND ${ACTIVE}
      ) b ON true
      GROUP BY s.id, p.name
    ) x WHERE x."inStockCount" > 0
    ORDER BY x.popularity DESC, x.title ASC`);
}

export type AssistantCatalogSeries = CuratedSeries & {
  aliases: string[];
};

/** Yapay zeka Öneri Asistanı için tüm canlı seriler (alternatif adlar ve stok/fiyat verisi dahil). */
export async function assistantCatalog(): Promise<AssistantCatalogSeries[]> {
  return rows<AssistantCatalogSeries>(sql`
    SELECT x.id, x.slug, x.title, x.aliases, x.publisher, x.author, x.volumes, x."inStockCount", x."totalCost",
           round(x."totalCost"::numeric / nullif(x."inStockCount", 0))::int AS "avgPrice",
           x."minPrice", x."coverUrl", x.completed, x.genres, x.popularity, x.description,
           x."jpVolumes", x."jpStatus", x."latestAt"
    FROM (
      SELECT s.id, s.slug, s.title, coalesce(array_to_json(s.aliases), '[]'::json) AS aliases,
             p.name AS publisher, s.author, s.status = 'completed' AS completed,
             s.popularity, s.description, s.jp_volumes AS "jpVolumes", s.jp_status::text AS "jpStatus",
             count(v.id)::int AS volumes,
             count(b.price)::int AS "inStockCount",
             coalesce(sum(b.price), 0)::int AS "totalCost",
             min(b.price) AS "minPrice",
             max(coalesce(v.release_date::text, v.created_at::date::text)) AS "latestAt",
             (array_agg(${COVER} ORDER BY v.number) FILTER (WHERE ${COVER} IS NOT NULL))[1] AS "coverUrl",
             coalesce((SELECT json_agg(g.name ORDER BY g.name) FROM series_genres sg JOIN genres g ON g.id = sg.genre_id WHERE sg.series_id = s.id), '[]'::json) AS genres
      FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed
      JOIN volumes v ON v.series_id = s.id AND ${HAS_LISTING}
      LEFT JOIN LATERAL (
        SELECT min(l.price) AS price FROM listings l JOIN stores st ON st.id = l.store_id
        WHERE l.volume_id = v.id AND l.in_stock AND ${ACTIVE}
      ) b ON true
      GROUP BY s.id, p.name
    ) x WHERE x."inStockCount" > 0
    ORDER BY x.popularity DESC, x.title ASC`);
}

export async function liveInStockSeriesCount(): Promise<number> {
  const [r] = await rows<{ n: number }>(sql`
    SELECT count(DISTINCT s.id)::int AS n
    FROM series s
    JOIN publishers p ON p.id = s.publisher_id AND p.allowed
    JOIN volumes v ON v.series_id = s.id
    JOIN listings l ON l.volume_id = v.id AND l.in_stock
    JOIN stores st ON st.id = l.store_id AND ${ACTIVE}`);
  return r?.n ?? 0;
}

export async function userLibrarySummary(userId: string): Promise<{ ownedTitles: string[]; favoriteTitles: string[] }> {
  const [owned, favs] = await Promise.all([
    rows<{ title: string }>(sql`
      SELECT DISTINCT s.title
      FROM collection_items c
      JOIN volumes v ON v.id = c.volume_id
      JOIN series s ON s.id = v.series_id
      WHERE c.user_id = ${userId}
      ORDER BY s.title ASC
      LIMIT 35`),
    rows<{ title: string }>(sql`
      SELECT s.title
      FROM favorites f
      JOIN series s ON s.id = f.series_id
      WHERE f.user_id = ${userId}
      ORDER BY f.created_at DESC
      LIMIT 20`),
  ]);
  return {
    ownedTitles: owned.map((x) => x.title),
    favoriteTitles: favs.map((x) => x.title),
  };
}

export async function lastCatalogSyncAt(): Promise<string | null> {
  const [r] = await rows<{ at: string | null }>(sql`
    SELECT max(finished_at)::text AS at FROM scraper_runs WHERE status IN ('success', 'partial')`);
  return r?.at ?? null;
}

export async function curatedShelves() {
  const [all, drops, lastSync] = await Promise.all([discoverCatalog(), realDrops(12), lastCatalogSyncAt()]);
  const completedAll = all.filter((s) => s.completed);
  const ongoingAll = all.filter((s) => !s.completed);
  const underBudget = completedAll
    .filter((s) => s.inStockCount === s.volumes && s.totalCost > 0 && s.totalCost <= 150_000)
    .sort((a, b) => a.totalCost - b.totalCost)
    .slice(0, 12);
  const shortGems = completedAll
    .filter((s) => s.volumes <= 4)
    .sort((a, b) => b.popularity - a.popularity || a.totalCost - b.totalCost)
    .slice(0, 12);
  const budgetLong = ongoingAll
    .filter((s) => s.volumes >= 5 && s.avgPrice > 0)
    .sort((a, b) => a.avgPrice - b.avgPrice)
    .slice(0, 12);
  return { all, completedAll, ongoingAll, underBudget, shortGems, budgetLong, drops, lastSync };
}

/** Anlık arama önerileri: seri + cilt + yayınevi (yazım hatası toleranslı). */
export type SearchSuggestion = {
  series: { slug: string; title: string; publisher: string; volumes: number; minPrice: number | null; coverUrl: string | null }[];
  volumes: { slug: string; title: string; number: number; label: string | null; price: number | null; store: string | null }[];
  publishers: { slug: string; name: string; series: number }[];
};
export async function searchSuggestions(rawQ: string): Promise<SearchSuggestion> {
  const q = fold(rawQ);
  if (q.length < 2) return { series: [], volumes: [], publishers: [] };
  const tokens = searchTokens(rawQ);
  const [allSeries, pubs] = await Promise.all([shelfSeries(), listPublishers()]);
  const scoredSeries = allSeries
    .map((s) => {
      const hay = fold(`${s.title} ${s.author ?? ""} ${s.publisher}`);
      const exact = tokens.length > 0 && tokens.every((t) => hay.includes(t)) ? 1 : 0;
      const fuzzy = seriesMatchScore(q, s.title, [], s.author);
      return { s, score: Math.max(exact, fuzzy) };
    })
    .filter((x) => x.score >= 0.52)
    .sort((a, b) => b.score - a.score || b.s.volumes - a.s.volumes)
    .slice(0, 5)
    .map(({ s }) => ({ slug: s.slug, title: s.title, publisher: s.publisher, volumes: s.volumes, minPrice: s.minPrice, coverUrl: s.coverUrl }));

  const matchedPubs = pubs
    .filter((p) => fold(p.name).includes(q) || fuzzyScore(q, p.name) >= 0.65)
    .slice(0, 3)
    .map(({ slug, name, series }) => ({ slug, name, series }));

  const volConds = tokens.map((t) =>
    /^\d+$/.test(t)
      ? sql`(' ' || v.search_text || ' ') LIKE ${`% ${t} %`}`
      : sql`v.search_text LIKE ${`%${t}%`}`);
  let vols = volConds.length
    ? await rows<{ slug: string; title: string; number: number; label: string | null; price: number | null; store: string | null }>(sql`
        SELECT v.slug, s.title, v.number, v.label, b.price, b.store
        FROM volumes v JOIN series s ON s.id = v.series_id JOIN publishers p ON p.id = s.publisher_id AND p.allowed AND ${HAS_LISTING}
        LEFT JOIN LATERAL (SELECT l.price, st.name AS store FROM listings l JOIN stores st ON st.id = l.store_id WHERE l.volume_id = v.id AND l.in_stock AND ${ACTIVE} ORDER BY l.price, l.id LIMIT 1) b ON true
        WHERE ${sql.join(volConds, sql` AND `)} ORDER BY s.popularity DESC, v.number LIMIT 5`)
    : [];
  if (!vols.length && scoredSeries.length) {
    vols = await rows<{ slug: string; title: string; number: number; label: string | null; price: number | null; store: string | null }>(sql`
      SELECT v.slug, s.title, v.number, v.label, b.price, b.store
      FROM volumes v JOIN series s ON s.id = v.series_id AND s.slug = ${scoredSeries[0].slug}
      LEFT JOIN LATERAL (SELECT l.price, st.name AS store FROM listings l JOIN stores st ON st.id = l.store_id WHERE l.volume_id = v.id AND l.in_stock AND ${ACTIVE} ORDER BY l.price, l.id LIMIT 1) b ON true
      ORDER BY v.number LIMIT 5`);
  }
  return { series: scoredSeries, volumes: vols, publishers: matchedPubs };
}

/** Herkese açık kullanıcı rafı (/raf/[handle]). */
export type PublicProfile = {
  userId: string; handle: string; totalOwned: number; totalRead: number; seriesCount: number; marketValue: number;
  topPublisher: string | null; followerCount: number; isFollowing: boolean; views: number; prefs: ShelfPrefs;
  shelves: PersonalShelfRow[];
};
export async function publicUserShelf(handle: string, viewerId?: string | null, countView = false): Promise<PublicProfile | null> {
  const clean = handle.trim().toLowerCase();
  if (!/^[a-z0-9_-]{3,24}$/.test(clean)) return null;
  const [u] = await rows<{ id: string; handle: string; prefs: unknown; views: number }>(sql`
    SELECT id, handle, shelf_prefs AS prefs, shelf_views AS views FROM users WHERE handle = ${clean} AND shelf_public = true`);
  if (!u) return null;
  const counted = countView && viewerId !== u.id;
  const [[stats], [followStats], shelves] = await Promise.all([
    rows<{ owned: number; read: number; value: number; topPub: string | null }>(sql`
      SELECT count(*)::int AS owned,
             count(*) FILTER (WHERE c.read)::int AS read,
             coalesce(sum(b.price), 0)::int AS value,
             (SELECT p.name FROM collection_items c2 JOIN volumes v2 ON v2.id = c2.volume_id JOIN series s2 ON s2.id = v2.series_id JOIN publishers p ON p.id = s2.publisher_id
              WHERE c2.user_id = ${u.id} GROUP BY p.name ORDER BY count(*) DESC LIMIT 1) AS "topPub"
      FROM collection_items c
      LEFT JOIN LATERAL (SELECT min(l.price) AS price FROM listings l JOIN stores st ON st.id = l.store_id WHERE l.volume_id = c.volume_id AND l.in_stock AND ${ACTIVE}) b ON true
      WHERE c.user_id = ${u.id}`),
    rows<{ followerCount: number; isFollowing: boolean }>(sql`
      SELECT (SELECT count(*)::int FROM shelf_follows WHERE followed_user_id = ${u.id}) AS "followerCount",
             ${viewerId ? sql`EXISTS (SELECT 1 FROM shelf_follows WHERE follower_id = ${viewerId} AND followed_user_id = ${u.id})` : sql`false`} AS "isFollowing"`),
    userOwnBookcase(u.id),
    counted ? rows(sql`UPDATE users SET shelf_views = shelf_views + 1 WHERE id = ${u.id}`) : Promise.resolve([]),
  ]);
  return {
    userId: u.id, handle: u.handle, totalOwned: stats?.owned ?? 0, totalRead: stats?.read ?? 0,
    seriesCount: shelves.length, marketValue: stats?.value ?? 0, topPublisher: stats?.topPub ?? null,
    followerCount: followStats?.followerCount ?? 0, isFollowing: Boolean(followStats?.isFollowing),
    views: (u.views ?? 0) + (counted ? 1 : 0), prefs: sanitizeShelfPrefs(u.prefs), shelves,
  };
}

/** Kullanıcının kayıtlı raf tercihleri ve görüntülenme sayısı. */
export async function userShelfPrefs(userId: string): Promise<{ prefs: ShelfPrefs; views: number }> {
  const [r] = await rows<{ prefs: unknown; views: number }>(sql`SELECT shelf_prefs AS prefs, shelf_views AS views FROM users WHERE id = ${userId}`);
  return { prefs: sanitizeShelfPrefs(r?.prefs), views: r?.views ?? 0 };
}

export type PublicShelfSummary = {
  userId: string; handle: string; ownedCount: number; seriesCount: number; followerCount: number;
  isFollowing: boolean; covers: string[];
};
export const followedShelves = (userId: string) => rows<PublicShelfSummary>(sql`
  SELECT u.id AS "userId", u.handle,
    (SELECT count(*)::int FROM collection_items c WHERE c.user_id = u.id) AS "ownedCount",
    (SELECT count(DISTINCT v.series_id)::int FROM collection_items c JOIN volumes v ON v.id = c.volume_id WHERE c.user_id = u.id) AS "seriesCount",
    (SELECT count(*)::int FROM shelf_follows sf2 WHERE sf2.followed_user_id = u.id) AS "followerCount",
    true AS "isFollowing",
    coalesce((SELECT array_agg(cov) FROM (
      SELECT DISTINCT ON (v.series_id) ${COVER} AS cov
      FROM collection_items c JOIN volumes v ON v.id = c.volume_id
      WHERE c.user_id = u.id AND ${COVER} IS NOT NULL
      ORDER BY v.series_id, v.number LIMIT 4
    ) t), '{}') AS covers
  FROM shelf_follows sf
  JOIN users u ON u.id = sf.followed_user_id AND u.shelf_public = true AND u.handle IS NOT NULL
  WHERE sf.follower_id = ${userId}
  ORDER BY sf.created_at DESC`);

export const discoverPublicShelves = (viewerId?: string | null, limit = 12) => rows<PublicShelfSummary>(sql`
  SELECT u.id AS "userId", u.handle,
    count(c.volume_id)::int AS "ownedCount",
    count(DISTINCT vo.series_id)::int AS "seriesCount",
    (SELECT count(*)::int FROM shelf_follows sf2 WHERE sf2.followed_user_id = u.id) AS "followerCount",
    ${viewerId ? sql`EXISTS (SELECT 1 FROM shelf_follows sf WHERE sf.follower_id = ${viewerId} AND sf.followed_user_id = u.id)` : sql`false`} AS "isFollowing",
    coalesce((SELECT array_agg(cov) FROM (
      SELECT DISTINCT ON (v.series_id) ${COVER} AS cov
      FROM collection_items c2 JOIN volumes v ON v.id = c2.volume_id
      WHERE c2.user_id = u.id AND ${COVER} IS NOT NULL
      ORDER BY v.series_id, v.number LIMIT 4
    ) t), '{}') AS covers
  FROM users u
  LEFT JOIN collection_items c ON c.user_id = u.id
  LEFT JOIN volumes vo ON vo.id = c.volume_id
  WHERE u.shelf_public = true AND u.handle IS NOT NULL
    ${viewerId ? sql`AND u.id <> ${viewerId}` : sql``}
  GROUP BY u.id
  ORDER BY "followerCount" DESC, "ownedCount" DESC, u.created_at DESC
  LIMIT ${limit}`);

export type FollowedSeriesRow = {
  id: number; slug: string; title: string; publisher: string; volumes: number;
  coverUrl: string | null; minPrice: number | null; completed: boolean;
};
export const userFavoriteSeries = (userId: string) => rows<FollowedSeriesRow>(sql`
  SELECT s.id, s.slug, s.title, p.name AS publisher, s.status = 'completed' AS completed,
    count(v.id)::int AS volumes,
    (array_agg(${COVER} ORDER BY v.number) FILTER (WHERE ${COVER} IS NOT NULL))[1] AS "coverUrl",
    min(m.price) AS "minPrice"
  FROM favorites f
  JOIN series s ON s.id = f.series_id
  JOIN publishers p ON p.id = s.publisher_id AND p.allowed
  JOIN volumes v ON v.series_id = s.id AND ${HAS_LISTING}
  LEFT JOIN LATERAL (SELECT min(l.price) AS price FROM listings l JOIN stores st ON st.id = l.store_id WHERE l.volume_id = v.id AND l.in_stock AND ${ACTIVE}) m ON true
  WHERE f.user_id = ${userId}
  GROUP BY s.id, p.name, f.created_at
  ORDER BY f.created_at DESC`);

/** Aktif sponsorlu mağaza slotları. */
export type SponsoredSpot = { id: number; storeId: number; store: string; homepage: string; placement: string; minPrice: number | null; inStockCount: number };
export const activeSponsored = (placement = "home") => rows<SponsoredSpot>(sql`
  SELECT sp.id, st.id AS "storeId", st.name AS store, st.homepage, sp.placement,
         min(l.price) FILTER (WHERE l.in_stock AND ${ACTIVE}) AS "minPrice",
         count(DISTINCT l.volume_id) FILTER (WHERE l.in_stock AND ${ACTIVE})::int AS "inStockCount"
  FROM sponsored_slots sp JOIN stores st ON st.id = sp.store_id AND st.active
  LEFT JOIN listings l ON l.store_id = st.id
  WHERE sp.active AND sp.placement IN (${placement}, 'all') AND now() BETWEEN sp.starts_at AND sp.ends_at
  GROUP BY sp.id, st.id ORDER BY sp.id LIMIT 3`);

/* ---------- Manga Haberleri Sorguları (Yalnızca Türkçe) ---------- */
export type NewsCard = {
  id: number; slug: string; title: string; summary: string | null; highlight: string | null; url: string;
  source: string; language: string; imageUrl: string | null; topic: string | null;
  seriesId: number | null; seriesTitle: string | null; seriesSlug: string | null;
  seriesCoverUrl: string | null; seriesMinPrice: number | null; seriesVolumes: number | null;
  publishedAt: string; total?: number;
};

const NEWS_SERIES_JOIN = sql`
  LEFT JOIN series se ON se.id = n.series_id
  LEFT JOIN LATERAL (
    SELECT count(v.id)::int AS vols,
           (array_agg(${COVER} ORDER BY v.number) FILTER (WHERE ${COVER} IS NOT NULL))[1] AS cover,
           min(b.price) AS min_price
    FROM volumes v
    LEFT JOIN LATERAL (
      SELECT min(l.price) AS price FROM listings l JOIN stores st ON st.id = l.store_id
      WHERE l.volume_id = v.id AND l.in_stock AND ${ACTIVE}
    ) b ON true
    WHERE v.series_id = se.id AND ${HAS_LISTING}
  ) sm ON se.id IS NOT NULL`;

export async function listNews(
  opts: { page?: number; limit?: number; source?: string | null; onlyWithManga?: boolean; topic?: "fuar" | null } = {},
) {
  const limit = opts.limit ?? 18;
  const page = Math.max(1, opts.page ?? 1);
  const conds: SQL[] = [sql`n.language = 'tr'`];
  if (opts.source) conds.push(sql`n.source = ${opts.source}`);
  if (opts.topic) conds.push(sql`n.topic = ${opts.topic}`);
  if (opts.onlyWithManga) conds.push(sql`n.series_id IS NOT NULL`);
  const items = await rows<NewsCard>(sql`
    SELECT n.id, n.slug, n.title, n.summary, n.highlight, n.url, n.source, n.language, n.image_url AS "imageUrl", n.topic,
           n.series_id AS "seriesId", se.title AS "seriesTitle", se.slug AS "seriesSlug",
           sm.cover AS "seriesCoverUrl", sm.min_price AS "seriesMinPrice", sm.vols AS "seriesVolumes",
           n.published_at::text AS "publishedAt", count(*) OVER ()::int AS total
    FROM news_items n ${NEWS_SERIES_JOIN}
    WHERE ${sql.join(conds, sql` AND `)}
    ORDER BY n.published_at DESC, n.id DESC
    LIMIT ${limit} OFFSET ${(page - 1) * limit}`);
  return { items, total: items[0]?.total ?? 0 };
}

export async function listNewsSources(topic: "fuar" | null = null): Promise<{ source: string; n: number }[]> {
  return rows<{ source: string; n: number }>(sql`
    SELECT source, count(*)::int AS n FROM news_items
    WHERE language = 'tr' ${topic ? sql`AND topic = ${topic}` : sql``}
    GROUP BY source ORDER BY n DESC, source ASC`);
}

/** Anime fuarı / festival / cosplay haberi sayısı (sekme rozetleri için). */
export async function countFairNews(): Promise<number> {
  const [r] = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM news_items WHERE language = 'tr' AND topic = 'fuar'`);
  return r?.n ?? 0;
}

export const getNewsBySlug = cache(async (slug: string) =>
  (await rows<NewsCard>(sql`
    SELECT n.id, n.slug, n.title, n.summary, n.highlight, n.url, n.source, n.language, n.image_url AS "imageUrl", n.topic,
           n.series_id AS "seriesId", se.title AS "seriesTitle", se.slug AS "seriesSlug",
           sm.cover AS "seriesCoverUrl", sm.min_price AS "seriesMinPrice", sm.vols AS "seriesVolumes",
           n.published_at::text AS "publishedAt"
    FROM news_items n ${NEWS_SERIES_JOIN}
    WHERE n.slug = ${slug} AND n.language = 'tr' LIMIT 1`))[0] ?? null);

export const newsForSeries = (seriesId: number, limit = 4) => rows<NewsCard>(sql`
  SELECT n.id, n.slug, n.title, n.summary, n.highlight, n.url, n.source, n.language, n.image_url AS "imageUrl", n.topic,
         n.series_id AS "seriesId", se.title AS "seriesTitle", se.slug AS "seriesSlug",
         sm.cover AS "seriesCoverUrl", sm.min_price AS "seriesMinPrice", sm.vols AS "seriesVolumes",
         n.published_at::text AS "publishedAt"
  FROM news_items n ${NEWS_SERIES_JOIN}
  WHERE n.series_id = ${seriesId} AND n.language = 'tr'
  ORDER BY n.published_at DESC LIMIT ${limit}`);

export type NewsRelatedSeries = {
  id: number; slug: string; title: string; publisher: string; volumes: number;
  coverUrl: string | null; minPrice: number | null;
};

/** Bir haberde geçen tüm katalog mangalarını (en fazla 4 seri) ve en ucuz ciltlerini döner. */
export async function relatedMangaForNews(item: NewsCard): Promise<{ series: NewsRelatedSeries[]; volumes: VolumeCard[] }> {
  const catalog = await rows<CatalogSeriesEntry>(sql`
    SELECT s.id, s.title, s.aliases, s.author
    FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed
    ORDER BY s.popularity DESC, s.id ASC`);
  const ids = new Set<number>();
  if (item.seriesId) ids.add(item.seriesId);
  for (const id of matchCatalogSeries(item.title, item.summary, catalog, 4)) ids.add(id);
  const picked = [...ids].slice(0, 4);
  if (!picked.length) return { series: [], volumes: [] };

  const idList = sql.join(picked.map((id) => sql`${id}`), sql`, `);
  const [series, volumes] = await Promise.all([
    rows<NewsRelatedSeries>(sql`
      SELECT s.id, s.slug, s.title, p.name AS publisher, count(v.id)::int AS volumes,
             (array_agg(${COVER} ORDER BY v.number) FILTER (WHERE ${COVER} IS NOT NULL))[1] AS "coverUrl",
             min(b.price) AS "minPrice"
      FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed
      JOIN volumes v ON v.series_id = s.id AND ${HAS_LISTING}
      LEFT JOIN LATERAL (
        SELECT min(l.price) AS price FROM listings l JOIN stores st ON st.id = l.store_id
        WHERE l.volume_id = v.id AND l.in_stock AND ${ACTIVE}
      ) b ON true
      WHERE s.id IN (${idList})
      GROUP BY s.id, p.name`),
    rows<VolumeCard>(sql`
      ${cards()} WHERE s.id IN (${idList}) AND b.price IS NOT NULL
      ORDER BY (s.id = ${picked[0]}) DESC, v.number ASC
      LIMIT 6`),
  ]);
  series.sort((a, b) => picked.indexOf(a.id) - picked.indexOf(b.id));
  return { series, volumes };
}

/** Kullanıcının kendi özel kitaplığı için sırt görünümlü raf verisi. */
export const userOwnBookcase = (userId: string) => rows<PersonalShelfRow>(sql`
  SELECT s.id, s.slug, s.title, s.author, p.name AS publisher, p.slug AS "publisherSlug", coalesce(s.shelf, 'Diğer') AS shelf, s.description, s.status = 'completed' AS completed,
    count(c.volume_id)::int AS volumes,
    count(c.volume_id) FILTER (WHERE c.read)::int AS "readCount",
    (SELECT count(*)::int FROM volumes vt WHERE vt.series_id = s.id) AS "totalVolumes",
    (extract(epoch FROM max(c.created_at)) * 1000)::float8 AS "addedAt",
    (array_agg(v.slug ORDER BY v.number))[1] AS first,
    (array_agg(${COVER} ORDER BY v.number) FILTER (WHERE ${COVER} IS NOT NULL))[1] AS "coverUrl",
    (array_agg(v.tone ORDER BY v.number) FILTER (WHERE v.tone IS NOT NULL))[1] AS tone,
    min(m.price) AS "minPrice", (array_agg(v.search_text))[1] AS "searchText",
    coalesce(jsonb_array_length(bn.items) > 0, false) AS "hasNote", bn.rating
  FROM collection_items c
  JOIN volumes v ON v.id = c.volume_id
  JOIN series s ON s.id = v.series_id
  JOIN publishers p ON p.id = s.publisher_id AND p.allowed
  LEFT JOIN book_notes bn ON bn.user_id = ${userId} AND bn.series_id = s.id
  LEFT JOIN LATERAL (SELECT min(l.price) AS price FROM listings l JOIN stores st ON st.id = l.store_id WHERE l.volume_id = v.id AND l.in_stock AND ${ACTIVE}) m ON true
  WHERE c.user_id = ${userId}
  GROUP BY s.id, p.name, p.slug, bn.items, bn.rating`);

/** Kişisel kitaplığın oyunlaştırma ve istatistik verisi (rozetler, seviye, yıllık hedef, büyüme grafiği). */
export async function shelfInsights(userId: string): Promise<ShelfInsights> {
  const [[t], community, monthly] = await Promise.all([
    rows<Omit<ShelfInsights, "monthly" | "reviews" | "helpful" | "posts" | "founder">>(sql`
      WITH own AS (
        SELECT c.volume_id, c.read, c.created_at, v.series_id, s.publisher_id
        FROM collection_items c JOIN volumes v ON v.id = c.volume_id JOIN series s ON s.id = v.series_id
        WHERE c.user_id = ${userId}
      ), per AS (
        SELECT series_id, count(*) AS n, (SELECT count(*) FROM volumes vt WHERE vt.series_id = own.series_id) AS total
        FROM own GROUP BY series_id
      )
      SELECT (SELECT count(*)::int FROM own) AS owned,
        (SELECT count(*)::int FROM own WHERE read) AS read,
        (SELECT count(*)::int FROM per) AS series,
        (SELECT count(*)::int FROM per WHERE n >= total AND total > 0) AS "completeSeries",
        (SELECT count(*)::int FROM book_notes WHERE user_id = ${userId} AND jsonb_array_length(items) > 0) AS notes,
        (SELECT count(*)::int FROM book_notes WHERE user_id = ${userId} AND rating IS NOT NULL) AS ratings,
        (SELECT count(DISTINCT sg.genre_id)::int FROM per JOIN series_genres sg ON sg.series_id = per.series_id) AS genres,
        (SELECT count(DISTINCT publisher_id)::int FROM own) AS publishers,
        (SELECT count(*)::int FROM shelf_follows WHERE followed_user_id = ${userId}) AS followers,
        (SELECT shelf_public AND handle IS NOT NULL FROM users WHERE id = ${userId}) AS "isPublic",
        (SELECT count(*)::int FROM own WHERE created_at >= date_trunc('year', now())) AS "addedThisYear",
        (SELECT count(*)::int FROM own WHERE created_at >= date_trunc('month', now())) AS "addedThisMonth"`),
    communityStats(userId),
    rows<{ month: string; n: number }>(sql`
      SELECT to_char(m, 'YYYY-MM') AS month,
        (SELECT count(*)::int FROM collection_items c WHERE c.user_id = ${userId}
           AND c.created_at >= m AND c.created_at < m + interval '1 month') AS n
      FROM generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m
      ORDER BY m`),
  ]);
  return { ...t, ...community, isPublic: Boolean(t.isPublic), monthly };
}

export type ShelfSuggestion = {
  id: number; slug: string; title: string; publisher: string; volumes: number; coverUrl: string | null; tone: string | null; reason: string;
};
/** Rafa yakışacak seriler: kullanıcının en çok sahip olduğu türlerden, rafında olmayan popüler seriler. */
export const shelfSuggestions = (userId: string, limit = 8) => rows<ShelfSuggestion>(sql`
  WITH mine AS (
    SELECT DISTINCT v.series_id FROM collection_items c JOIN volumes v ON v.id = c.volume_id WHERE c.user_id = ${userId}
  ), taste AS (
    SELECT sg.genre_id, count(*) AS w FROM mine JOIN series_genres sg ON sg.series_id = mine.series_id GROUP BY sg.genre_id
  )
  SELECT s.id, s.slug, s.title, p.name AS publisher, count(DISTINCT v.id)::int AS volumes,
    (array_agg(${COVER} ORDER BY v.number) FILTER (WHERE ${COVER} IS NOT NULL))[1] AS "coverUrl",
    (array_agg(v.tone ORDER BY v.number) FILTER (WHERE v.tone IS NOT NULL))[1] AS tone,
    coalesce((SELECT g.name FROM series_genres sg JOIN taste t ON t.genre_id = sg.genre_id JOIN genres g ON g.id = sg.genre_id
              WHERE sg.series_id = s.id ORDER BY t.w DESC LIMIT 1), 'Popüler') AS reason
  FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed
  JOIN volumes v ON v.series_id = s.id AND ${HAS_LISTING}
  WHERE s.id NOT IN (SELECT series_id FROM mine)
  GROUP BY s.id, p.name
  ORDER BY coalesce((SELECT sum(t.w) FROM series_genres sg JOIN taste t ON t.genre_id = sg.genre_id WHERE sg.series_id = s.id), 0) DESC,
    s.popularity DESC, s.id
  LIMIT ${limit}`);

export type ShelfCompatibility = { pct: number; common: { slug: string; title: string }[]; fromThem: ShelfSuggestion[] };
/** İki raf arasındaki uyum: ortak seriler ve ziyaretçinin rafında olmayan, sahibinin rafındaki seriler. */
export async function shelfCompatibility(viewerId: string, ownerId: string): Promise<ShelfCompatibility> {
  const [stats, common, fromThem] = await Promise.all([
    rows<{ a: number; b: number; both: number }>(sql`
      WITH va AS (SELECT DISTINCT v.series_id FROM collection_items c JOIN volumes v ON v.id = c.volume_id WHERE c.user_id = ${viewerId}),
           vb AS (SELECT DISTINCT v.series_id FROM collection_items c JOIN volumes v ON v.id = c.volume_id WHERE c.user_id = ${ownerId})
      SELECT (SELECT count(*)::int FROM va) AS a, (SELECT count(*)::int FROM vb) AS b,
             (SELECT count(*)::int FROM va JOIN vb USING (series_id)) AS both`),
    rows<{ slug: string; title: string }>(sql`
      SELECT s.slug, s.title FROM series s
      WHERE s.id IN (SELECT v.series_id FROM collection_items c JOIN volumes v ON v.id = c.volume_id WHERE c.user_id = ${viewerId})
        AND s.id IN (SELECT v.series_id FROM collection_items c JOIN volumes v ON v.id = c.volume_id WHERE c.user_id = ${ownerId})
      ORDER BY s.popularity DESC LIMIT 10`),
    rows<ShelfSuggestion>(sql`
      SELECT s.id, s.slug, s.title, p.name AS publisher,
        (SELECT count(*)::int FROM volumes vt WHERE vt.series_id = s.id) AS volumes,
        (array_agg(${COVER} ORDER BY v.number) FILTER (WHERE ${COVER} IS NOT NULL))[1] AS "coverUrl",
        (array_agg(v.tone ORDER BY v.number) FILTER (WHERE v.tone IS NOT NULL))[1] AS tone,
        'Rafında var' AS reason
      FROM collection_items c JOIN volumes v ON v.id = c.volume_id
      JOIN series s ON s.id = v.series_id JOIN publishers p ON p.id = s.publisher_id AND p.allowed
      WHERE c.user_id = ${ownerId}
        AND s.id NOT IN (SELECT v2.series_id FROM collection_items c2 JOIN volumes v2 ON v2.id = c2.volume_id WHERE c2.user_id = ${viewerId})
      GROUP BY s.id, p.name
      ORDER BY count(*) DESC, s.popularity DESC LIMIT 6`),
  ]);
  const st = stats[0] ?? { a: 0, b: 0, both: 0 };
  const union = st.a + st.b - st.both;
  // Jaccard tek başına küçük raflarda çok düşük çıkar; ortak serilerin küçük rafa oranıyla harmanlanır.
  const pct = union ? Math.round(((st.both / union) * 0.5 + (st.both / Math.max(1, Math.min(st.a, st.b))) * 0.5) * 100) : 0;
  return { pct: Math.min(100, pct), common, fromThem };
}
