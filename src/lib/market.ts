/**
 * Mangastik İkinci El Pazarı — ilan çekirdeği: listeleme/arama sorguları, vitrin, ilan oluşturma ve düzenleme.
 * Teklif/sipariş: market-orders.ts · Mesaj/favori/alarm/şikayet: market-social.ts · Gelir: market-revenue.ts
 */
import { randomBytes } from "node:crypto";
import { cache } from "react";
import { sql, type SQL } from "drizzle-orm";
import { getDb, rows, rowsOn } from "@/db/client";
import * as s from "@/db/schema";
import { fold, searchTokens, slugify } from "@/lib/text";
import { notifyMany } from "./market-notify";
import {
  CONDITIONS,
  CONDITION_TAGS,
  DELIVERY_MODES,
  MARKET_LIMITS,
  TURKEY_CITIES,
  generateListingCopy,
  type DeliveryMode,
  type MarketCondition,
} from "./market-shared";
import { formatPrice } from "./text";

export const ACTIVE_STORE = sql`l.match_status IN ('auto','approved') AND st.active`;
const COVER_SQL = sql`coalesce('/kapak/' || v.cover_file, CASE WHEN v.cover_url LIKE 'https://img.kitapyurdu.com/%' OR v.cover_url LIKE 'https://i.dr.com.tr/%' THEN v.cover_url END)`;

export type MarketListingCard = {
  id: number;
  slug: string;
  sellerId: string;
  sellerKey: string;
  sellerName: string;
  sellerHandle: string | null;
  sellerShelfPublic: boolean;
  sellerRating: number | null;
  sellerReviewCount: number;
  sellerSales: number;
  sellerPro: boolean;
  shopName: string | null;
  sellerOnVacation: boolean;
  vacationNote: string | null;
  seriesId: number | null;
  seriesTitle: string | null;
  seriesSlug: string | null;
  publisher: string | null;
  author: string | null;
  volumeId: number | null;
  volumeSlug: string | null;
  isSet: boolean;
  volumeSpec: string | null;
  volumeCount: number;
  title: string;
  description: string;
  condition: MarketCondition;
  conditionTags: string[];
  price: number;
  previousPrice: number | null;
  retailPrice: number | null;
  retailStore: string | null;
  rare: boolean;
  city: string;
  district: string | null;
  deliveryMode: DeliveryMode;
  shippingPayer: "alici" | "satici";
  swapOk: boolean;
  swapWants: string | null;
  photos: string[];
  fallbackCover: string | null;
  status: string;
  flagged: boolean;
  views: number;
  favoriteCount: number;
  highlighted: boolean;
  promotedTop: boolean;
  showcase: boolean;
  seriesTop: boolean;
  bumpedAt: string;
  expiresAt: string | null;
  createdAt: string;
  total?: number;
};

const BASE_SELECT = sql`
  SELECT
    m.id, m.slug, m.seller_id AS "sellerId",
    coalesce(u.handle, u.id::text) AS "sellerKey",
    coalesce(nullif(ms.shop_name, ''), '@' || u.handle, 'Üye #' || left(u.id::text, 6)) AS "sellerName",
    u.handle AS "sellerHandle",
    u.shelf_public AS "sellerShelfPublic",
    sr.avg_rating AS "sellerRating",
    coalesce(sr.review_count, 0)::int AS "sellerReviewCount",
    coalesce(sr.sales, 0)::int AS "sellerSales",
    coalesce(ms.pro_until > now(), false) AS "sellerPro",
    CASE WHEN ms.pro_until > now() THEN ms.shop_name END AS "shopName",
    coalesce(ms.vacation_until > now(), false) AS "sellerOnVacation",
    CASE WHEN ms.vacation_until > now() THEN ms.vacation_note END AS "vacationNote",
    m.series_id AS "seriesId", se.title AS "seriesTitle", se.slug AS "seriesSlug",
    p.name AS publisher, se.author,
    m.volume_id AS "volumeId", v.slug AS "volumeSlug",
    m.is_set AS "isSet", m.volume_spec AS "volumeSpec", m.volume_count AS "volumeCount",
    m.title, m.description, m.condition, m.condition_tags AS "conditionTags",
    m.price, m.previous_price AS "previousPrice",
    coalesce(vol_best.price, ser_best.price * m.volume_count)::int AS "retailPrice",
    coalesce(vol_best.store, ser_best.store) AS "retailStore",
    (m.volume_id IS NOT NULL AND vol_best.price IS NULL AND coalesce(vol_any.n, 0) > 0) AS rare,
    m.city, m.district,
    m.delivery_mode AS "deliveryMode", m.shipping_payer AS "shippingPayer",
    m.swap_ok AS "swapOk", m.swap_wants AS "swapWants",
    m.photos,
    coalesce(${COVER_SQL}, ser_cov.cover) AS "fallbackCover",
    m.status, m.flagged, m.views,
    (SELECT count(*)::int FROM market_favorites f WHERE f.listing_id = m.id) AS "favoriteCount",
    coalesce(pr.highlight, false) AS highlighted,
    coalesce(pr.top, false) AS "promotedTop",
    coalesce(pr.showcase, false) AS showcase,
    coalesce(pr.series_top, false) AS "seriesTop",
    m.bumped_at::text AS "bumpedAt", m.expires_at::text AS "expiresAt", m.created_at::text AS "createdAt"
`;

const BASE_FROM = sql`
  FROM market_listings m
  JOIN users u ON u.id = m.seller_id
  LEFT JOIN market_sellers ms ON ms.user_id = m.seller_id
  LEFT JOIN series se ON se.id = m.series_id
  LEFT JOIN publishers p ON p.id = se.publisher_id
  LEFT JOIN volumes v ON v.id = m.volume_id
  LEFT JOIN LATERAL (
    SELECT round(avg(r.rating)::numeric, 1)::float AS avg_rating, count(*)::int AS review_count,
      (SELECT count(*)::int FROM market_orders o WHERE o.seller_id = m.seller_id AND o.status = 'completed') AS sales
    FROM market_reviews r WHERE r.seller_id = m.seller_id
  ) sr ON true
  LEFT JOIN LATERAL (
    SELECT bool_or(kind = 'vurgu') AS highlight, bool_or(kind = 'ust_sira') AS top,
      bool_or(kind = 'vitrin') AS showcase, bool_or(kind = 'seri') AS series_top
    FROM market_promotions pr WHERE pr.listing_id = m.id AND pr.starts_at <= now() AND pr.ends_at > now()
  ) pr ON true
  LEFT JOIN LATERAL (
    SELECT l.price, st.name AS store
    FROM listings l JOIN stores st ON st.id = l.store_id
    WHERE m.volume_id IS NOT NULL AND l.volume_id = m.volume_id AND l.in_stock AND ${ACTIVE_STORE}
    ORDER BY l.price ASC LIMIT 1
  ) vol_best ON true
  LEFT JOIN LATERAL (
    SELECT count(*)::int AS n
    FROM listings l JOIN stores st ON st.id = l.store_id
    WHERE m.volume_id IS NOT NULL AND l.volume_id = m.volume_id AND ${ACTIVE_STORE}
  ) vol_any ON true
  LEFT JOIN LATERAL (
    SELECT min(l.price)::int AS price, (array_agg(st.name ORDER BY l.price ASC))[1] AS store
    FROM volumes v2
    JOIN listings l ON l.volume_id = v2.id AND l.in_stock
    JOIN stores st ON st.id = l.store_id AND ${ACTIVE_STORE}
    WHERE m.volume_id IS NULL AND m.series_id IS NOT NULL AND v2.series_id = m.series_id
  ) ser_best ON true
  LEFT JOIN LATERAL (
    SELECT coalesce('/kapak/' || v3.cover_file, CASE WHEN v3.cover_url LIKE 'https://img.kitapyurdu.com/%' OR v3.cover_url LIKE 'https://i.dr.com.tr/%' THEN v3.cover_url END) AS cover
    FROM volumes v3
    WHERE m.volume_id IS NULL AND m.series_id IS NOT NULL AND v3.series_id = m.series_id
      AND (v3.cover_file IS NOT NULL OR v3.cover_url LIKE 'https://img.kitapyurdu.com/%' OR v3.cover_url LIKE 'https://i.dr.com.tr/%')
    ORDER BY v3.number ASC LIMIT 1
  ) ser_cov ON true
`;

/** Alıcıya görünür ilan: yayında, şikayetle gizlenmemiş, satıcısı tatilde değil. */
const VISIBLE = sql`m.status = 'active' AND NOT m.flagged AND (ms.vacation_until IS NULL OR ms.vacation_until <= now())`;

export type MarketSort = "yeni" | "ucuz" | "avantaj" | "pahali";

export type MarketFilter = {
  q?: string;
  city?: string;
  condition?: string;
  delivery?: string;
  type?: "tek" | "set" | "";
  min?: number | null;
  max?: number | null;
  sort?: MarketSort;
  page?: number;
  limit?: number;
  seriesId?: number;
  volumeIds?: number[];
  sellerId?: string;
  swap?: boolean;
  rare?: boolean;
  excludeIds?: number[];
};

function filterConds(f: MarketFilter): SQL[] {
  const conds: SQL[] = [VISIBLE];
  if (f.q) for (const tok of searchTokens(f.q)) conds.push(sql`m.search_text LIKE ${`%${tok}%`}`);
  if (f.city && (TURKEY_CITIES as readonly string[]).includes(f.city)) conds.push(sql`m.city = ${f.city}`);
  if (f.condition && Object.hasOwn(CONDITIONS, f.condition)) conds.push(sql`m.condition = ${f.condition}`);
  if (f.delivery === "elden") conds.push(sql`m.delivery_mode IN ('elden', 'ikisi')`);
  else if (f.delivery === "kargo") conds.push(sql`m.delivery_mode IN ('kargo', 'ikisi')`);
  if (f.type === "set") conds.push(sql`m.is_set = true`);
  else if (f.type === "tek") conds.push(sql`m.is_set = false`);
  if (f.min && f.min > 0) conds.push(sql`m.price >= ${Math.round(f.min * 100)}`);
  if (f.max && f.max > 0) conds.push(sql`m.price <= ${Math.round(f.max * 100)}`);
  if (f.seriesId) conds.push(sql`m.series_id = ${f.seriesId}`);
  if (f.volumeIds?.length) conds.push(sql`m.volume_id IN (${sql.join(f.volumeIds.map((id) => sql`${id}`), sql`, `)})`);
  if (f.sellerId) conds.push(sql`m.seller_id = ${f.sellerId}`);
  if (f.swap) conds.push(sql`m.swap_ok`);
  if (f.rare) conds.push(sql`m.volume_id IS NOT NULL AND vol_best.price IS NULL AND coalesce(vol_any.n, 0) > 0`);
  if (f.excludeIds?.length) conds.push(sql`m.id NOT IN (${sql.join(f.excludeIds.map((id) => sql`${id}`), sql`, `)})`);
  return conds;
}

const RETAIL = sql`coalesce(vol_best.price, ser_best.price * m.volume_count)`;
function sortSql(sort: MarketSort | undefined): SQL {
  if (sort === "ucuz") return sql`m.price ASC, m.bumped_at DESC`;
  if (sort === "pahali") return sql`m.price DESC, m.bumped_at DESC`;
  if (sort === "avantaj") {
    return sql`CASE WHEN ${RETAIL} > m.price THEN (${RETAIL} - m.price)::float / ${RETAIL} ELSE -1 END DESC, m.bumped_at DESC`;
  }
  return sql`m.bumped_at DESC, m.id DESC`;
}

export async function listMarketListings(f: MarketFilter = {}) {
  const limit = Math.min(48, Math.max(1, f.limit ?? 24));
  const page = Math.max(1, f.page ?? 1);
  const items = await rows<MarketListingCard>(sql`
    ${BASE_SELECT}, count(*) OVER ()::int AS total
    ${BASE_FROM}
    WHERE ${sql.join(filterConds(f), sql` AND `)}
    ORDER BY ${sortSql(f.sort)}
    LIMIT ${limit} OFFSET ${(page - 1) * limit}`);
  return { items, total: items[0]?.total ?? 0 };
}

/** "Aramalarda Üst Sıra" paketli, filtreye uyan ilanlar (rastgele döner; adil gösterim). */
export async function featuredListings(f: MarketFilter = {}, limit = 4) {
  return rows<MarketListingCard>(sql`
    ${BASE_SELECT}
    ${BASE_FROM}
    WHERE ${sql.join(filterConds(f), sql` AND `)} AND coalesce(pr.top, false)
    ORDER BY random()
    LIMIT ${limit}`);
}

/** Ana sayfa vitrini: YALNIZCA "Ana Sayfa Vitrini" paketi aktif ilanlar. */
export async function homeShowcase(limit = 12) {
  return rows<MarketListingCard>(sql`
    ${BASE_SELECT}
    ${BASE_FROM}
    WHERE ${VISIBLE} AND coalesce(pr.showcase, false)
    ORDER BY random()
    LIMIT ${limit}`);
}

export const getMarketListingBySlug = cache(async (slug: string) =>
  (await rows<MarketListingCard>(sql`
    ${BASE_SELECT}
    ${BASE_FROM}
    WHERE m.slug = ${slug} AND m.status <> 'removed'
    LIMIT 1`))[0] ?? null);

/** Seri sayfası ikinci el kutusu: Seri Vitrini paketliler önce, sonra en ucuzlar. */
export const marketListingsForSeries = (seriesId: number, limit = 6) => rows<MarketListingCard>(sql`
  ${BASE_SELECT}
  ${BASE_FROM}
  WHERE m.series_id = ${seriesId} AND ${VISIBLE}
  ORDER BY coalesce(pr.series_top, false) DESC, m.price ASC, m.bumped_at DESC
  LIMIT ${limit}`);

/** Belirli ciltlerin en ucuz ikinci el ilanları (eksik cilt tamamlama). */
export async function cheapestForVolumes(volumeIds: number[]) {
  if (!volumeIds.length) return [];
  return rows<MarketListingCard>(sql`
    SELECT DISTINCT ON (x."volumeId") x.* FROM (
      ${BASE_SELECT}
      ${BASE_FROM}
      WHERE ${VISIBLE} AND m.volume_id IN (${sql.join(volumeIds.map((id) => sql`${id}`), sql`, `)})
    ) x
    ORDER BY x."volumeId", x.price ASC`);
}

/** Aynı satıcının paket siparişe eklenebilecek diğer yayındaki ilanları. */
export async function sellerOtherListings(sellerId: string, excludeId: number, limit = 12) {
  return rows<MarketListingCard>(sql`
    ${BASE_SELECT}
    ${BASE_FROM}
    WHERE ${VISIBLE} AND m.seller_id = ${sellerId} AND m.id <> ${excludeId}
    ORDER BY m.series_id NULLS LAST, m.price ASC
    LIMIT ${limit}`);
}

export async function marketStats() {
  const [row] = await rows<{ active: number; sold: number }>(sql`
    SELECT count(*) FILTER (WHERE status = 'active' AND NOT flagged)::int AS active, count(*) FILTER (WHERE status = 'sold')::int AS sold
    FROM market_listings`);
  const cities = await rows<{ city: string; count: number }>(sql`
    SELECT city, count(*)::int AS count FROM market_listings WHERE status = 'active' AND NOT flagged GROUP BY city ORDER BY count DESC LIMIT 12`);
  const series = await rows<{ slug: string; title: string; count: number }>(sql`
    SELECT se.slug, se.title, count(*)::int AS count FROM market_listings m JOIN series se ON se.id = m.series_id
    WHERE m.status = 'active' AND NOT m.flagged GROUP BY se.slug, se.title ORDER BY count DESC LIMIT 12`);
  return { active: row?.active ?? 0, sold: row?.sold ?? 0, cities, series };
}

/** İlan görüntülenme sayacı (satıcının kendi ziyareti sayılmaz). */
export async function countListingView(listingId: number) {
  await rows(sql`UPDATE market_listings SET views = views + 1 WHERE id = ${listingId} RETURNING id`);
}

/* ---------------- Satış sihirbazı katalog yardımcıları ---------------- */

/** Satıcı için hızlı katalog arama (seri + ciltler + güncel en ucuz sıfır fiyat). */
export async function searchCatalogForSell(q: string) {
  const tokens = searchTokens(q);
  const where = tokens.length
    ? sql`AND ${sql.join(tokens.map((t) => sql`lower(s.title || ' ' || coalesce(s.author, '') || ' ' || p.name) LIKE ${`%${t}%`}`), sql` AND `)}`
    : sql``;
  return rows<{
    id: number; slug: string; title: string; author: string | null; publisher: string;
    coverUrl: string | null; minRetailPrice: number | null; volumeCount: number;
  }>(sql`
    SELECT s.id, s.slug, s.title, s.author, p.name AS publisher,
      (SELECT coalesce('/kapak/' || v.cover_file, v.cover_url) FROM volumes v WHERE v.series_id = s.id AND coalesce(v.cover_file, v.cover_url) IS NOT NULL ORDER BY v.number LIMIT 1) AS "coverUrl",
      (SELECT min(l.price)::int FROM volumes v JOIN listings l ON l.volume_id = v.id AND l.in_stock JOIN stores st ON st.id = l.store_id AND ${ACTIVE_STORE} WHERE v.series_id = s.id) AS "minRetailPrice",
      (SELECT count(*)::int FROM volumes v WHERE v.series_id = s.id) AS "volumeCount"
    FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed
    WHERE 1=1 ${where}
    ORDER BY s.popularity DESC, s.title ASC
    LIMIT 12`);
}

export async function seriesVolumesForSell(seriesId: number) {
  return rows<{ id: number; number: number; label: string | null; isbn: string | null; retailPrice: number | null; coverUrl: string | null }>(sql`
    SELECT v.id, v.number, v.label, v.isbn,
      ${COVER_SQL} AS "coverUrl",
      (SELECT min(l.price)::int FROM listings l JOIN stores st ON st.id = l.store_id AND ${ACTIVE_STORE} WHERE l.volume_id = v.id AND l.in_stock) AS "retailPrice"
    FROM volumes v
    WHERE v.series_id = ${seriesId}
    ORDER BY v.number ASC, v.id ASC`);
}

export async function lookupVolumeByIsbnForSell(isbn: string) {
  const digits = isbn.replace(/[^0-9Xx]/g, "");
  if (digits.length < 10 || digits.length > 13) return null;
  const [row] = await rows<{
    seriesId: number; seriesTitle: string; author: string | null; publisher: string;
    volumeId: number; number: number; label: string | null; retailPrice: number | null; coverUrl: string | null;
  }>(sql`
    SELECT s.id AS "seriesId", s.title AS "seriesTitle", s.author, p.name AS publisher,
      v.id AS "volumeId", v.number, v.label, ${COVER_SQL} AS "coverUrl",
      (SELECT min(l.price)::int FROM listings l JOIN stores st ON st.id = l.store_id AND ${ACTIVE_STORE} WHERE l.volume_id = v.id AND l.in_stock) AS "retailPrice"
    FROM volumes v
    JOIN series s ON s.id = v.series_id
    JOIN publishers p ON p.id = s.publisher_id
    WHERE v.isbn = ${digits}
    LIMIT 1`);
  return row ?? null;
}

/** Kullanıcının kendi rafındaki serileri "Tek tıkla sat" seçeneği için döndürür. */
export async function userShelfForSell(userId: string) {
  return rows<{
    seriesId: number; title: string; author: string | null; publisher: string;
    ownedCount: number; ownedNumbers: number[]; minRetailPrice: number | null; coverUrl: string | null;
  }>(sql`
    SELECT s.id AS "seriesId", s.title, s.author, p.name AS publisher,
      count(c.volume_id)::int AS "ownedCount",
      array_agg(v.number ORDER BY v.number) AS "ownedNumbers",
      (SELECT min(l.price)::int FROM volumes v2 JOIN listings l ON l.volume_id = v2.id AND l.in_stock JOIN stores st ON st.id = l.store_id AND ${ACTIVE_STORE} WHERE v2.series_id = s.id) AS "minRetailPrice",
      (array_agg(${COVER_SQL} ORDER BY v.number) FILTER (WHERE coalesce(v.cover_file, v.cover_url) IS NOT NULL))[1] AS "coverUrl"
    FROM collection_items c
    JOIN volumes v ON v.id = c.volume_id
    JOIN series s ON s.id = v.series_id
    JOIN publishers p ON p.id = s.publisher_id
    WHERE c.user_id = ${userId}
    GROUP BY s.id, p.name
    ORDER BY s.title ASC
    LIMIT 40`);
}


/* ---------------- İlan oluşturma ve düzenleme ---------------- */

const VALID_PHOTO = /^\/api\/pazar\/foto\/ilan-[0-9a-f]{16,32}\.webp$/;
const ALLOWED_TAGS = new Set<string>(CONDITION_TAGS);
export const isValidPhoto = (p: unknown): p is string => typeof p === "string" && VALID_PHOTO.test(p);

export type CreateListingInput = {
  seriesId?: number | null;
  volumeId?: number | null;
  isSet?: boolean;
  volumeSpec?: string;
  volumeCount?: number;
  title: string;
  description: string;
  condition: string;
  conditionTags?: string[];
  priceTl: number;
  city: string;
  district?: string;
  deliveryMode: string;
  shippingPayer?: string;
  photos?: string[];
  swapOk?: boolean;
  swapWants?: string;
};

type Limits = { maxActive: number; maxPrice: number; isPro: boolean; isNew: boolean; active: number };

/** Satıcının ilan limitleri: yeni hesap < ücretsiz < Pro Dükkan. */
export async function sellerLimits(sellerId: string): Promise<Limits> {
  const [r] = await rows<{ isPro: boolean; isNew: boolean; active: number }>(sql`
    SELECT
      coalesce((SELECT pro_until > now() FROM market_sellers WHERE user_id = ${sellerId}), false) AS "isPro",
      (u.created_at > now() - interval '7 days'
        AND NOT EXISTS (SELECT 1 FROM market_orders o WHERE o.seller_id = u.id AND o.status = 'completed')) AS "isNew",
      (SELECT count(*)::int FROM market_listings WHERE seller_id = u.id AND status IN ('active','reserved')) AS active
    FROM users u WHERE u.id = ${sellerId}`);
  const isPro = Boolean(r?.isPro);
  const isNew = Boolean(r?.isNew) && !isPro;
  return {
    isPro,
    isNew,
    active: r?.active ?? 0,
    maxActive: isPro ? MARKET_LIMITS.proActiveListings : isNew ? MARKET_LIMITS.newSellerActiveListings : MARKET_LIMITS.freeActiveListings,
    maxPrice: isNew ? MARKET_LIMITS.newSellerMaxPriceKurus : 5_000_000,
  };
}

function limitError(l: Limits, adding = 1): string | null {
  if (l.active + adding <= l.maxActive) return null;
  if (l.isNew) return `Yeni satıcılar ilk satışlarını tamamlayana veya hesapları 7 günlük olana kadar en fazla ${l.maxActive} aktif ilan açabilir.`;
  if (!l.isPro) return `Ücretsiz hesaplarda en fazla ${l.maxActive} aktif ilan olabilir. Pro Dükkan ile sınırsız ilan açabilirsin.`;
  return `En fazla ${l.maxActive} aktif ilan olabilir.`;
}

type Normalized = Omit<CreateListingInput, "priceTl" | "district" | "swapWants" | "condition" | "deliveryMode" | "shippingPayer" | "conditionTags" | "photos" | "isSet" | "volumeCount" | "volumeSpec" | "swapOk"> & {
  price: number; condition: MarketCondition; deliveryMode: DeliveryMode; shippingPayer: "alici" | "satici";
  isSet: boolean; volumeCount: number; volumeSpec: string; conditionTags: string[]; photos: string[];
  district: string | null; swapOk: boolean; swapWants: string | null;
};

function normalize(input: CreateListingInput, maxPrice: number): Normalized | { error: string } {
  const title = String(input.title ?? "").trim().slice(0, 140);
  const description = String(input.description ?? "").trim().slice(0, 2000);
  if (title.length < 5) return { error: "İlan başlığı en az 5 karakter olmalı." };
  if (description.length < 10) return { error: "İlan açıklaması en az 10 karakter olmalı." };
  const price = Math.round(Number(input.priceTl) * 100);
  if (!Number.isFinite(price) || price < 2000 || price > maxPrice) {
    return { error: `Fiyat 20 TL ile ${formatPrice(maxPrice)} arasında olmalı.` };
  }
  const isSet = Boolean(input.isSet);
  const volumeCount = Math.min(200, Math.max(1, Math.round(Number(input.volumeCount) || 1)));
  return {
    ...input,
    title,
    description,
    price,
    condition: Object.hasOwn(CONDITIONS, input.condition) ? (input.condition as MarketCondition) : "cok_iyi",
    deliveryMode: Object.hasOwn(DELIVERY_MODES, input.deliveryMode) ? (input.deliveryMode as DeliveryMode) : "ikisi",
    shippingPayer: input.shippingPayer === "satici" ? "satici" : "alici",
    city: (TURKEY_CITIES as readonly string[]).includes(input.city) ? input.city : "İstanbul",
    district: input.district?.trim().slice(0, 60) || null,
    isSet,
    volumeCount,
    volumeSpec: input.volumeSpec?.trim().slice(0, 60) || (isSet ? `${volumeCount} Cilt Set` : "1. Cilt"),
    conditionTags: (input.conditionTags ?? []).filter((t) => ALLOWED_TAGS.has(t)).slice(0, 8),
    photos: (input.photos ?? []).filter(isValidPhoto).slice(0, 8),
    swapOk: Boolean(input.swapOk),
    swapWants: input.swapOk ? input.swapWants?.trim().slice(0, 200) || null : null,
  };
}

async function insertListing(sellerId: string, n: Normalized): Promise<{ id: number; slug: string }> {
  let seriesId: number | null = null;
  let seriesMeta = "";
  if (n.seriesId && Number.isInteger(n.seriesId)) {
    const [se] = await rows<{ id: number; meta: string }>(sql`
      SELECT s.id, s.title || ' ' || coalesce(s.author, '') || ' ' || p.name AS meta
      FROM series s JOIN publishers p ON p.id = s.publisher_id WHERE s.id = ${n.seriesId}`);
    if (se) {
      seriesId = se.id;
      seriesMeta = se.meta;
    }
  }
  let volumeId: number | null = null;
  if (!n.isSet && n.volumeId && Number.isInteger(n.volumeId)) {
    const [vo] = await rows<{ id: number; seriesId: number; meta: string }>(sql`
      SELECT v.id, v.series_id AS "seriesId", s.title || ' ' || coalesce(s.author, '') || ' ' || p.name AS meta
      FROM volumes v JOIN series s ON s.id = v.series_id JOIN publishers p ON p.id = s.publisher_id WHERE v.id = ${n.volumeId}`);
    if (vo) {
      volumeId = vo.id;
      seriesId = vo.seriesId;
      seriesMeta = vo.meta;
    }
  }
  const slug = `${slugify(n.title).slice(0, 68) || "manga-ilan"}-${randomBytes(3).toString("hex")}`;
  const searchText = fold(`${n.title} ${n.description} ${seriesMeta} ${n.volumeSpec} ${n.city} ${n.district ?? ""} ${CONDITIONS[n.condition].label} ${n.conditionTags.join(" ")} ${n.swapOk ? "takas" : ""}`);
  const now = new Date();
  const [created] = await (await getDb()).insert(s.marketListings).values({
    slug, sellerId, seriesId, volumeId,
    isSet: n.isSet, volumeSpec: n.volumeSpec, volumeCount: n.volumeCount,
    title: n.title, description: n.description, condition: n.condition, conditionTags: n.conditionTags,
    price: n.price, city: n.city, district: n.district, deliveryMode: n.deliveryMode, shippingPayer: n.shippingPayer,
    photos: n.photos, status: "active", searchText, swapOk: n.swapOk, swapWants: n.swapWants,
    bumpedAt: now, expiresAt: new Date(now.getTime() + MARKET_LIMITS.listingDays * 86_400_000),
  }).returning({ id: s.marketListings.id, slug: s.marketListings.slug });
  return created;
}

export async function createMarketListing(
  sellerId: string,
  input: CreateListingInput,
): Promise<{ ok: true; slug: string; id: number } | { ok: false; error: string }> {
  const limits = await sellerLimits(sellerId);
  const err = limitError(limits);
  if (err) return { ok: false, error: err };
  const n = normalize(input, limits.maxPrice);
  if ("error" in n) return { ok: false, error: n.error };
  const created = await insertListing(sellerId, n);
  return { ok: true, ...created };
}

export type BulkItem = { volumeId: number; condition: string; priceTl: number };
export type BulkCommon = { city: string; district?: string; deliveryMode: string; shippingPayer?: string };

/** Kitaplıktan toplu ilan: her cilt için otomatik başlık/açıklama üretir. Ücretsiz 10, Pro 50 cilde kadar. */
export async function createBulkListings(sellerId: string, items: BulkItem[], common: BulkCommon) {
  const limits = await sellerLimits(sellerId);
  const max = limits.isPro ? 50 : 10;
  const list = items.filter((i) => Number.isInteger(i.volumeId) && i.volumeId > 0).slice(0, max);
  if (!list.length) return { ok: false as const, error: "En az bir cilt seç." };
  const err = limitError(limits, list.length);
  if (err) return { ok: false as const, error: err };
  const ids = list.map((i) => i.volumeId);
  const meta = await rows<{ id: number; seriesId: number; title: string; author: string | null; publisher: string; number: number; label: string | null; owned: boolean }>(sql`
    SELECT v.id, s.id AS "seriesId", s.title, s.author, p.name AS publisher, v.number, v.label,
      EXISTS (SELECT 1 FROM collection_items c WHERE c.user_id = ${sellerId} AND c.volume_id = v.id) AS owned
    FROM volumes v JOIN series s ON s.id = v.series_id JOIN publishers p ON p.id = s.publisher_id
    WHERE v.id IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`);
  const byId = new Map(meta.map((m) => [m.id, m]));
  const created: { id: number; slug: string }[] = [];
  const errors: string[] = [];
  for (const it of list) {
    const m = byId.get(it.volumeId);
    if (!m || !m.owned) {
      errors.push(`#${it.volumeId}: kitaplığında bulunamadı`);
      continue;
    }
    const condition = (Object.hasOwn(CONDITIONS, it.condition) ? it.condition : "cok_iyi") as MarketCondition;
    const spec = `${m.label ?? m.number}. Cilt`;
    const deliveryMode = (Object.hasOwn(DELIVERY_MODES, common.deliveryMode) ? common.deliveryMode : "ikisi") as DeliveryMode;
    const copy = generateListingCopy({
      seriesTitle: m.title, publisher: m.publisher, author: m.author, isSet: false, volumeSpec: spec, condition,
      conditionTags: [], city: common.city, deliveryMode, shippingPayer: common.shippingPayer === "satici" ? "satici" : "alici",
    });
    const n = normalize({
      seriesId: m.seriesId, volumeId: m.id, isSet: false, volumeSpec: spec, volumeCount: 1, ...copy, condition,
      priceTl: it.priceTl, city: common.city, district: common.district, deliveryMode, shippingPayer: common.shippingPayer,
    }, limits.maxPrice);
    if ("error" in n) {
      errors.push(`${m.title} ${spec}: ${n.error}`);
      continue;
    }
    created.push(await insertListing(sellerId, n));
  }
  return { ok: true as const, created, errors };
}

export type ListingAction = "sold" | "active" | "removed" | "price" | "swap";

export async function updateSellerListing(
  userId: string,
  listingId: number,
  action: ListingAction,
  opts: { priceTl?: number; swapOk?: boolean; swapWants?: string } = {},
): Promise<{ ok: boolean; error?: string; priceDrop?: { from: number; to: number } }> {
  const db = await getDb();
  // İşlemden önce okunur: işlem içinde ikinci bağlantı istemek havuzu (yerelde tek bağlantıyı) kilitleyebilir.
  const limits = await sellerLimits(userId);
  return db.transaction(async (tx) => {
    const [cur] = await rowsOn<{ id: number; sellerId: string; status: string; price: number; title: string; slug: string }>(tx, sql`
      SELECT id, seller_id AS "sellerId", status, price, title, slug FROM market_listings WHERE id = ${listingId} FOR UPDATE`);
    if (!cur || cur.sellerId !== userId || cur.status === "removed") return { ok: false, error: "İlan bulunamadı." };
    if (cur.status === "reserved" && action !== "price" && action !== "swap") {
      return { ok: false, error: "Açık siparişi olan ilan değiştirilemez. Önce siparişi tamamla veya iptal et." };
    }
    if (action === "price") {
      const p = Math.round(Number(opts.priceTl) * 100);
      if (!Number.isFinite(p) || p < 2000) return { ok: false, error: "Geçersiz fiyat." };
      if (p > limits.maxPrice) return { ok: false, error: `Fiyat en fazla ${formatPrice(limits.maxPrice)} olabilir.` };
      if (cur.status === "reserved") return { ok: false, error: "Rezerve ilanın fiyatı değiştirilemez." };
      const drop = p < cur.price;
      await rowsOn(tx, sql`
        UPDATE market_listings SET price = ${p}, previous_price = ${drop ? cur.price : null}, updated_at = now()
        WHERE id = ${listingId} RETURNING id`);
      return { ok: true, ...(drop && { priceDrop: { from: cur.price, to: p } }) };
    }
    if (action === "swap") {
      await rowsOn(tx, sql`
        UPDATE market_listings SET swap_ok = ${Boolean(opts.swapOk)}, swap_wants = ${opts.swapOk ? opts.swapWants?.trim().slice(0, 200) || null : null}, updated_at = now()
        WHERE id = ${listingId} RETURNING id`);
      return { ok: true };
    }
    if (action === "sold") {
      if (cur.status !== "active") return { ok: false, error: "Yalnızca yayındaki ilan satıldı işaretlenebilir." };
      await rowsOn(tx, sql`UPDATE market_listings SET status = 'sold', updated_at = now() WHERE id = ${listingId} RETURNING id`);
      return { ok: true };
    }
    if (action === "active") {
      if (cur.status !== "sold" && cur.status !== "expired") return { ok: false, error: "İlan zaten yayında." };
      const err = limitError(limits);
      if (err) return { ok: false, error: err };
      await rowsOn(tx, sql`
        UPDATE market_listings SET status = 'active', expires_at = now() + make_interval(days => ${MARKET_LIMITS.listingDays}), updated_at = now()
        WHERE id = ${listingId} RETURNING id`);
      return { ok: true };
    }
    await rowsOn(tx, sql`UPDATE market_listings SET status = 'removed', updated_at = now() WHERE id = ${listingId} RETURNING id`);
    // Bekleyen teklifler düşer.
    await rowsOn(tx, sql`UPDATE market_offers SET status = 'expired', updated_at = now() WHERE listing_id = ${listingId} AND status IN ('pending','countered','accepted') RETURNING id`);
    return { ok: true };
  });
}

/** Fiyat düşüşünü ilanı favoriye ekleyenlere bildirir. */
export async function notifyPriceDrop(listingId: number, from: number, to: number) {
  const [l] = await rows<{ slug: string; title: string }>(sql`SELECT slug, title FROM market_listings WHERE id = ${listingId}`);
  if (!l) return;
  const fans = await rows<{ userId: string }>(sql`SELECT user_id AS "userId" FROM market_favorites WHERE listing_id = ${listingId}`);
  await notifyMany(
    fans.map((f) => f.userId),
    `Favori ilanının fiyatı düştü: ${l.title} ${formatPrice(from)} → ${formatPrice(to)}`,
    `/ikinci-el/${l.slug}`,
  );
}

/** Pro: tüm yayındaki ilanlarda yüzde indirim/zam. */
export async function bulkReprice(userId: string, pct: number): Promise<{ ok: boolean; error?: string; changed?: number }> {
  if (!Number.isFinite(pct) || pct === 0 || pct < -50 || pct > 50) return { ok: false, error: "Oran -%50 ile +%50 arasında olmalı." };
  const [pro] = await rows<{ pro: boolean }>(sql`SELECT coalesce(bool_or(pro_until > now()), false) AS pro FROM market_sellers WHERE user_id = ${userId}`);
  if (!pro?.pro) return { ok: false, error: "Toplu fiyat güncelleme Pro Dükkan özelliğidir." };
  const changed = await rows<{ id: number; old: number; price: number }>(sql`
    WITH upd AS (
      SELECT id, price AS old, least(5000000, greatest(2000, round(price * (100 + ${Math.round(pct)}) / 100.0 / 100) * 100))::int AS np
      FROM market_listings WHERE seller_id = ${userId} AND status = 'active'
    )
    UPDATE market_listings m SET price = upd.np, previous_price = CASE WHEN upd.np < upd.old THEN upd.old ELSE NULL END, updated_at = now()
    FROM upd WHERE m.id = upd.id
    RETURNING m.id, upd.old, m.price`);
  for (const c of changed) if (c.price < c.old) await notifyPriceDrop(c.id, c.old, c.price);
  return { ok: true, changed: changed.length };
}

/** Satıcının ilan yönetim listesi (paket durumu, görüntülenme, favori, teklif sayıları ile). */
export async function sellerListings(userId: string) {
  return rows<{
    id: number; slug: string; title: string; price: number; previousPrice: number | null; status: string; condition: string; city: string;
    createdAt: string; expiresAt: string | null; bumpedAt: string; views: number; favorites: number; offers: number;
    promos: { kind: string; endsAt: string }[]; swapOk: boolean; swapWants: string | null; flagged: boolean;
  }>(sql`
    SELECT m.id, m.slug, m.title, m.price, m.previous_price AS "previousPrice", m.status, m.condition, m.city,
      m.created_at::text AS "createdAt", m.expires_at::text AS "expiresAt", m.bumped_at::text AS "bumpedAt", m.views,
      (SELECT count(*)::int FROM market_favorites f WHERE f.listing_id = m.id) AS favorites,
      (SELECT count(*)::int FROM market_offers o WHERE o.listing_id = m.id) AS offers,
      coalesce((SELECT json_agg(json_build_object('kind', kind, 'endsAt', e)) FROM (
        SELECT kind, max(ends_at)::text AS e FROM market_promotions WHERE listing_id = m.id AND ends_at > now() AND kind <> 'yenile' GROUP BY kind
      ) p), '[]'::json) AS promos,
      m.swap_ok AS "swapOk", m.swap_wants AS "swapWants", m.flagged
    FROM market_listings m
    WHERE m.seller_id = ${userId} AND m.status <> 'removed'
    ORDER BY (m.status = 'active') DESC, m.bumped_at DESC LIMIT 200`);
}
