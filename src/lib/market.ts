import { randomBytes } from "node:crypto";
import { cache } from "react";
import { and, eq, sql, type SQL } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import * as s from "@/db/schema";
import { fold, searchTokens, slugify } from "@/lib/text";
import {
  calculateMangastikFees,
  CONDITIONS,
  CONDITION_TAGS,
  DELIVERY_MODES,
  TURKEY_CITIES,
  type DeliveryMode,
  type MarketCondition,
} from "./market-shared";

const ACTIVE_STORE = sql`l.match_status IN ('auto','approved') AND st.active`;
const COVER_SQL = sql`coalesce('/kapak/' || v.cover_file, CASE WHEN v.cover_url LIKE 'https://img.kitapyurdu.com/%' OR v.cover_url LIKE 'https://i.dr.com.tr/%' THEN v.cover_url END)`;

export type MarketListingCard = {
  id: number;
  slug: string;
  sellerId: string;
  sellerName: string;
  sellerHandle: string | null;
  sellerShelfPublic: boolean;
  sellerRating: number | null;
  sellerReviewCount: number;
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
  retailPrice: number | null;
  retailStore: string | null;
  city: string;
  district: string | null;
  deliveryMode: DeliveryMode;
  shippingPayer: "alici" | "satici";
  photos: string[];
  fallbackCover: string | null;
  status: string;
  views: number;
  createdAt: string;
  total?: number;
};

const BASE_SELECT = sql`
  SELECT
    m.id, m.slug, m.seller_id AS "sellerId",
    coalesce('@' || u.handle, 'Üye #' || left(u.id::text, 6)) AS "sellerName",
    u.handle AS "sellerHandle",
    u.shelf_public AS "sellerShelfPublic",
    sr.avg_rating AS "sellerRating",
    coalesce(sr.review_count, 0)::int AS "sellerReviewCount",
    m.series_id AS "seriesId", se.title AS "seriesTitle", se.slug AS "seriesSlug",
    p.name AS publisher, se.author,
    m.volume_id AS "volumeId", v.slug AS "volumeSlug",
    m.is_set AS "isSet", m.volume_spec AS "volumeSpec", m.volume_count AS "volumeCount",
    m.title, m.description, m.condition, m.condition_tags AS "conditionTags",
    m.price,
    coalesce(vol_best.price, ser_best.price * m.volume_count)::int AS "retailPrice",
    coalesce(vol_best.store, ser_best.store) AS "retailStore",
    m.city, m.district,
    m.delivery_mode AS "deliveryMode", m.shipping_payer AS "shippingPayer",
    m.photos,
    coalesce(${COVER_SQL}, ser_cov.cover) AS "fallbackCover",
    m.status, m.views, m.created_at::text AS "createdAt"
`;

const BASE_FROM = sql`
  FROM market_listings m
  JOIN users u ON u.id = m.seller_id
  LEFT JOIN series se ON se.id = m.series_id
  LEFT JOIN publishers p ON p.id = se.publisher_id
  LEFT JOIN volumes v ON v.id = m.volume_id
  LEFT JOIN LATERAL (
    SELECT round(avg(r.rating)::numeric, 1)::float AS avg_rating, count(*)::int AS review_count
    FROM market_reviews r WHERE r.seller_id = m.seller_id
  ) sr ON true
  LEFT JOIN LATERAL (
    SELECT l.price, st.name AS store
    FROM listings l JOIN stores st ON st.id = l.store_id
    WHERE m.volume_id IS NOT NULL AND l.volume_id = m.volume_id AND l.in_stock AND ${ACTIVE_STORE}
    ORDER BY l.price ASC LIMIT 1
  ) vol_best ON true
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

export type MarketFilter = {
  q?: string;
  city?: string;
  condition?: string;
  delivery?: string;
  type?: "tek" | "set" | "";
  min?: number | null;
  max?: number | null;
  sort?: "yeni" | "ucuz" | "avantaj" | "pahali";
  page?: number;
  limit?: number;
};

export async function listMarketListings(f: MarketFilter = {}) {
  const limit = Math.min(48, Math.max(1, f.limit ?? 24));
  const page = Math.max(1, f.page ?? 1);
  const conds: SQL[] = [sql`m.status = 'active'`];

  if (f.q) {
    for (const tok of searchTokens(f.q)) conds.push(sql`m.search_text LIKE ${`%${tok}%`}`);
  }
  if (f.city && (TURKEY_CITIES as readonly string[]).includes(f.city)) {
    conds.push(sql`m.city = ${f.city}`);
  }
  if (f.condition && Object.hasOwn(CONDITIONS, f.condition)) {
    conds.push(sql`m.condition = ${f.condition}`);
  }
  if (f.delivery === "elden") {
    conds.push(sql`m.delivery_mode IN ('elden', 'ikisi')`);
  } else if (f.delivery === "kargo") {
    conds.push(sql`m.delivery_mode IN ('kargo', 'ikisi')`);
  }
  if (f.type === "set") conds.push(sql`m.is_set = true`);
  else if (f.type === "tek") conds.push(sql`m.is_set = false`);
  if (f.min && f.min > 0) conds.push(sql`m.price >= ${Math.round(f.min * 100)}`);
  if (f.max && f.max > 0) conds.push(sql`m.price <= ${Math.round(f.max * 100)}`);

  const order =
    f.sort === "ucuz"
      ? sql`m.price ASC, m.created_at DESC`
      : f.sort === "pahali"
        ? sql`m.price DESC, m.created_at DESC`
        : f.sort === "avantaj"
          ? sql`CASE WHEN coalesce(vol_best.price, ser_best.price * m.volume_count) > m.price THEN (coalesce(vol_best.price, ser_best.price * m.volume_count) - m.price)::float / coalesce(vol_best.price, ser_best.price * m.volume_count) ELSE -1 END DESC, m.created_at DESC`
          : sql`m.created_at DESC, m.id DESC`;

  const items = await rows<MarketListingCard>(sql`
    ${BASE_SELECT}, count(*) OVER ()::int AS total
    ${BASE_FROM}
    WHERE ${sql.join(conds, sql` AND `)}
    ORDER BY ${order}
    LIMIT ${limit} OFFSET ${(page - 1) * limit}`);

  return { items, total: items[0]?.total ?? 0 };
}

export const getMarketListingBySlug = cache(async (slug: string) =>
  (await rows<MarketListingCard>(sql`
    ${BASE_SELECT}
    ${BASE_FROM}
    WHERE m.slug = ${slug} AND m.status <> 'removed'
    LIMIT 1`))[0] ?? null);

export const marketListingsForSeries = (seriesId: number, limit = 6) => rows<MarketListingCard>(sql`
  ${BASE_SELECT}
  ${BASE_FROM}
  WHERE m.series_id = ${seriesId} AND m.status = 'active'
  ORDER BY m.price ASC, m.created_at DESC
  LIMIT ${limit}`);

export async function marketStats() {
  const [row] = await rows<{ active: number; sold: number; avgSavingsPct: number | null }>(sql`
    SELECT
      count(*) FILTER (WHERE status = 'active')::int AS active,
      count(*) FILTER (WHERE status = 'sold')::int AS sold
    FROM market_listings`);
  const cities = await rows<{ city: string; count: number }>(sql`
    SELECT city, count(*)::int AS count FROM market_listings WHERE status = 'active' GROUP BY city ORDER BY count DESC LIMIT 12`);
  return { active: row?.active ?? 0, sold: row?.sold ?? 0, cities };
}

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

const VALID_PHOTO = /^\/api\/pazar\/foto\/ilan-[0-9a-f]{16,32}\.webp$/;
const ALLOWED_TAGS = new Set<string>(CONDITION_TAGS);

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
};

export async function createMarketListing(sellerId: string, input: CreateListingInput): Promise<{ ok: true; slug: string; id: number } | { ok: false; error: string }> {
  const title = input.title.trim().slice(0, 140);
  const description = input.description.trim().slice(0, 2000);
  if (title.length < 5) return { ok: false, error: "İlan başlığı en az 5 karakter olmalı." };
  if (description.length < 10) return { ok: false, error: "İlan açıklaması en az 10 karakter olmalı." };

  const price = Math.round(Number(input.priceTl) * 100);
  if (!Number.isFinite(price) || price < 2000 || price > 5_000_000) {
    return { ok: false, error: "Fiyat 20 TL ile 50.000 TL arasında olmalı." };
  }
  const condition: MarketCondition = Object.hasOwn(CONDITIONS, input.condition) ? (input.condition as MarketCondition) : "cok_iyi";
  const deliveryMode: DeliveryMode = Object.hasOwn(DELIVERY_MODES, input.deliveryMode) ? (input.deliveryMode as DeliveryMode) : "ikisi";
  const shippingPayer = input.shippingPayer === "satici" ? "satici" : "alici";
  const city = (TURKEY_CITIES as readonly string[]).includes(input.city) ? input.city : "İstanbul";
  const district = input.district?.trim().slice(0, 60) || null;
  const isSet = Boolean(input.isSet);
  const volumeCount = Math.min(200, Math.max(1, Math.round(Number(input.volumeCount) || 1)));
  const volumeSpec = input.volumeSpec?.trim().slice(0, 60) || (isSet ? `${volumeCount} Cilt Set` : "1. Cilt");
  const conditionTags = (input.conditionTags ?? []).filter((t) => ALLOWED_TAGS.has(t)).slice(0, 8);
  const photos = (input.photos ?? []).filter((p) => typeof p === "string" && VALID_PHOTO.test(p)).slice(0, 5);

  let seriesId: number | null = null;
  let seriesMeta = "";
  if (input.seriesId && Number.isInteger(input.seriesId)) {
    const [se] = await rows<{ id: number; title: string; author: string | null; pub: string }>(sql`
      SELECT s.id, s.title, s.author, p.name AS pub FROM series s JOIN publishers p ON p.id = s.publisher_id WHERE s.id = ${input.seriesId}`);
    if (se) {
      seriesId = se.id;
      seriesMeta = `${se.title} ${se.author ?? ""} ${se.pub}`;
    }
  }
  let volumeId: number | null = null;
  if (!isSet && input.volumeId && Number.isInteger(input.volumeId)) {
    const [vo] = await rows<{ id: number; seriesId: number }>(sql`SELECT id, series_id AS "seriesId" FROM volumes WHERE id = ${input.volumeId}`);
    if (vo) {
      volumeId = vo.id;
      seriesId = vo.seriesId;
    }
  }

  const suffix = randomBytes(3).toString("hex");
  const slug = `${slugify(title).slice(0, 68) || "manga-ilan"}-${suffix}`;
  const searchText = fold(`${title} ${description} ${seriesMeta} ${volumeSpec} ${city} ${district ?? ""} ${CONDITIONS[condition].label} ${conditionTags.join(" ")}`);

  const [created] = await (await getDb()).insert(s.marketListings).values({
    slug,
    sellerId,
    seriesId,
    volumeId,
    isSet,
    volumeSpec,
    volumeCount,
    title,
    description,
    condition,
    conditionTags,
    price,
    city,
    district,
    deliveryMode,
    shippingPayer,
    photos,
    status: "active",
    searchText,
  }).returning({ id: s.marketListings.id, slug: s.marketListings.slug });

  return { ok: true, id: created.id, slug: created.slug };
}

export async function updateSellerListing(
  userId: string,
  listingId: number,
  action: "sold" | "active" | "removed" | "price",
  priceTl?: number,
): Promise<{ ok: boolean; error?: string }> {
  const db = await getDb();
  const [cur] = await rows<{ id: number; sellerId: string; status: string }>(sql`
    SELECT id, seller_id AS "sellerId", status FROM market_listings WHERE id = ${listingId}`);
  if (!cur || cur.sellerId !== userId) return { ok: false, error: "İlan bulunamadı." };
  if (action === "price") {
    const p = Math.round(Number(priceTl) * 100);
    if (!Number.isFinite(p) || p < 2000 || p > 5_000_000) return { ok: false, error: "Geçersiz fiyat." };
    await db.update(s.marketListings).set({ price: p, updatedAt: new Date() }).where(eq(s.marketListings.id, listingId));
    return { ok: true };
  }
  await db.update(s.marketListings).set({ status: action, updatedAt: new Date() }).where(eq(s.marketListings.id, listingId));
  return { ok: true };
}

export async function createMarketOffer(
  buyerId: string,
  listingId: number,
  offerPriceTl: number,
  message?: string,
): Promise<{ ok: boolean; error?: string }> {
  const [l] = await rows<{ id: number; sellerId: string; price: number; status: string }>(sql`
    SELECT id, seller_id AS "sellerId", price, status FROM market_listings WHERE id = ${listingId}`);
  if (!l || l.status !== "active") return { ok: false, error: "Bu ilan artık aktif değil." };
  if (l.sellerId === buyerId) return { ok: false, error: "Kendi ilanına teklif veremezsin." };
  const offerPrice = Math.round(Number(offerPriceTl) * 100);
  const minAllowed = Math.max(1500, Math.round(l.price * 0.45));
  if (!Number.isFinite(offerPrice) || offerPrice < minAllowed || offerPrice >= l.price) {
    return { ok: false, error: `Teklif ${(minAllowed / 100).toFixed(0)} TL ile ilan fiyatı arasında olmalı.` };
  }
  await (await getDb()).insert(s.marketOffers).values({
    listingId,
    buyerId,
    offerPrice,
    message: message?.trim().slice(0, 300) || null,
    status: "pending",
  });
  return { ok: true };
}

export async function respondMarketOffer(
  userId: string,
  offerId: number,
  decision: "accepted" | "rejected" | "cancelled",
  reply?: string,
): Promise<{ ok: boolean; error?: string }> {
  const [o] = await rows<{ id: number; buyerId: string; sellerId: string; status: string }>(sql`
    SELECT o.id, o.buyer_id AS "buyerId", l.seller_id AS "sellerId", o.status
    FROM market_offers o JOIN market_listings l ON l.id = o.listing_id
    WHERE o.id = ${offerId}`);
  if (!o || o.status !== "pending") return { ok: false, error: "Teklif artık beklemiyor." };
  if (decision === "cancelled") {
    if (o.buyerId !== userId) return { ok: false, error: "Yetkisiz işlem." };
  } else {
    if (o.sellerId !== userId) return { ok: false, error: "Yetkisiz işlem." };
  }
  await (await getDb()).update(s.marketOffers).set({
    status: decision,
    sellerReply: reply?.trim().slice(0, 240) || null,
    updatedAt: new Date(),
  }).where(eq(s.marketOffers.id, offerId));
  return { ok: true };
}

/**
 * Sipariş / güvenli rezervasyon başlatır.
 * Alıcının kabul edilmiş teklifi varsa otomatik olarak o fiyattan hesaplanır; atomik kilitle çift satışı engeller.
 */
export async function createMarketOrder(
  buyerId: string,
  listingId: number,
  deliveryMethod: "kargo" | "elden",
  shippingAddress?: string,
  buyerNote?: string,
): Promise<{ ok: true; orderCode: string } | { ok: false; error: string }> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [l] = await rows<{
      id: number; sellerId: string; price: number; volumeCount: number; deliveryMode: string; shippingPayer: "alici" | "satici"; status: string;
    }>(sql`
      SELECT id, seller_id AS "sellerId", price, volume_count AS "volumeCount",
             delivery_mode AS "deliveryMode", shipping_payer AS "shippingPayer", status
      FROM market_listings WHERE id = ${listingId}`);
    if (!l || l.status !== "active") return { ok: false, error: "İlan artık satışta değil." };
    if (l.sellerId === buyerId) return { ok: false, error: "Kendi ilanını satın alamazsın." };
    if (deliveryMethod === "kargo" && l.deliveryMode === "elden") return { ok: false, error: "Satıcı yalnızca elden teslim seçmiş." };
    if (deliveryMethod === "elden" && l.deliveryMode === "kargo") return { ok: false, error: "Satıcı yalnızca kargo ile gönderim seçmiş." };
    const addr = shippingAddress?.trim().slice(0, 350) || null;
    if (deliveryMethod === "kargo" && (!addr || addr.length < 10)) {
      return { ok: false, error: "Kargo teslimatı için açık teslimat adresi gir." };
    }

    // Alıcıya kabul edilmiş teklif varsa fiyatı ondan al.
    const [accepted] = await rows<{ offerPrice: number }>(sql`
      SELECT offer_price AS "offerPrice" FROM market_offers
      WHERE listing_id = ${listingId} AND buyer_id = ${buyerId} AND status = 'accepted'
      ORDER BY updated_at DESC LIMIT 1`);
    const itemPrice = accepted?.offerPrice ?? l.price;
    const fees = calculateMangastikFees(itemPrice, l.volumeCount, deliveryMethod, l.shippingPayer);

    const locked = await tx.update(s.marketListings)
      .set({ status: "reserved", updatedAt: new Date() })
      .where(and(eq(s.marketListings.id, listingId), eq(s.marketListings.status, "active")))
      .returning({ id: s.marketListings.id });
    if (!locked.length) return { ok: false, error: "İlan az önce başka bir kullanıcı tarafından rezerve edildi." };

    const orderCode = `MNG-${randomBytes(3).toString("hex").toUpperCase()}`;
    await tx.insert(s.marketOrders).values({
      orderCode,
      listingId,
      buyerId,
      sellerId: l.sellerId,
      itemPrice: fees.itemPrice,
      buyerProtectionFee: fees.buyerProtectionFee,
      sellerCommission: fees.sellerCommission,
      shippingFee: l.shippingPayer === "alici" ? fees.shippingFee : 0,
      totalPaid: fees.buyerTotal,
      deliveryMethod,
      status: "awaiting_shipment",
      shippingAddress: addr,
      buyerNote: buyerNote?.trim().slice(0, 300) || null,
    });
    return { ok: true, orderCode };
  });
}

export async function updateMarketOrder(
  userId: string,
  orderId: number,
  action: "ship" | "complete" | "dispute" | "cancel",
  opts: { carrier?: string; tracking?: string } = {},
): Promise<{ ok: boolean; error?: string }> {
  const db = await getDb();
  const [o] = await rows<{ id: number; listingId: number; buyerId: string; sellerId: string; status: string }>(sql`
    SELECT id, listing_id AS "listingId", buyer_id AS "buyerId", seller_id AS "sellerId", status
    FROM market_orders WHERE id = ${orderId}`);
  if (!o) return { ok: false, error: "Sipariş bulunamadı." };

  const now = new Date();
  if (action === "ship") {
    if (o.sellerId !== userId || o.status !== "awaiting_shipment") return { ok: false, error: "Kargo bilgisi girilemez." };
    const tracking = opts.tracking?.trim().slice(0, 60);
    if (!tracking || tracking.length < 4) return { ok: false, error: "Geçerli kargo takip kodu gir." };
    await db.update(s.marketOrders).set({
      status: "shipped",
      shippingCarrier: opts.carrier?.trim().slice(0, 40) || "Anlaşmalı Kargo",
      trackingCode: tracking,
      updatedAt: now,
    }).where(eq(s.marketOrders.id, orderId));
    return { ok: true };
  }
  if (action === "complete") {
    if (o.buyerId !== userId || !["awaiting_shipment", "shipped"].includes(o.status)) return { ok: false, error: "Onay verilemez." };
    await db.update(s.marketOrders).set({ status: "completed", updatedAt: now }).where(eq(s.marketOrders.id, orderId));
    await db.update(s.marketListings).set({ status: "sold", updatedAt: now }).where(eq(s.marketListings.id, o.listingId));
    return { ok: true };
  }
  if (action === "dispute") {
    if (o.buyerId !== userId || !["awaiting_shipment", "shipped"].includes(o.status)) return { ok: false, error: "İade talebi açılamaz." };
    await db.update(s.marketOrders).set({ status: "disputed", updatedAt: now }).where(eq(s.marketOrders.id, orderId));
    return { ok: true };
  }
  if (action === "cancel") {
    if (![o.buyerId, o.sellerId].includes(userId) || o.status !== "awaiting_shipment") {
      return { ok: false, error: "Kargoya verilmiş sipariş doğrudan iptal edilemez; sorun varsa iade talebi aç." };
    }
    await db.update(s.marketOrders).set({ status: "cancelled", updatedAt: now }).where(eq(s.marketOrders.id, orderId));
    await db.update(s.marketListings).set({ status: "active", updatedAt: now }).where(eq(s.marketListings.id, o.listingId));
    return { ok: true };
  }
  return { ok: false, error: "Geçersiz işlem." };
}

export async function submitMarketReview(buyerId: string, orderId: number, rating: number, comment?: string): Promise<{ ok: boolean; error?: string }> {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { ok: false, error: "Puan 1 ile 5 arasında olmalı." };
  const [o] = await rows<{ id: number; buyerId: string; sellerId: string; status: string }>(sql`
    SELECT id, buyer_id AS "buyerId", seller_id AS "sellerId", status FROM market_orders WHERE id = ${orderId}`);
  if (!o || o.buyerId !== buyerId || o.status !== "completed") return { ok: false, error: "Sadece tamamlanan siparişler değerlendirilebilir." };
  await (await getDb()).insert(s.marketReviews).values({
    orderId,
    reviewerId: buyerId,
    sellerId: o.sellerId,
    rating,
    comment: comment?.trim().slice(0, 400) || null,
  }).onConflictDoNothing();
  return { ok: true };
}

/** Kullanıcının İkinci El Paneli: ilanları, gelen/giden teklifleri ve alış/satış siparişleri. */
export async function userMarketDashboard(userId: string) {
  const [myListings, incomingOffers, myOffers, sales, purchases] = await Promise.all([
    rows<{ id: number; slug: string; title: string; price: number; status: string; condition: string; city: string; createdAt: string; photos: string[] }>(sql`
      SELECT id, slug, title, price, status, condition, city, created_at::text AS "createdAt", photos
      FROM market_listings WHERE seller_id = ${userId} AND status <> 'removed' ORDER BY created_at DESC LIMIT 60`),
    rows<{ id: number; listingId: number; listingTitle: string; listingSlug: string; listingPrice: number; buyerName: string; offerPrice: number; message: string | null; status: string; createdAt: string }>(sql`
      SELECT o.id, o.listing_id AS "listingId", l.title AS "listingTitle", l.slug AS "listingSlug", l.price AS "listingPrice",
             coalesce('@' || u.handle, 'Üye #' || left(u.id::text, 6)) AS "buyerName",
             o.offer_price AS "offerPrice", o.message, o.status, o.created_at::text AS "createdAt"
      FROM market_offers o
      JOIN market_listings l ON l.id = o.listing_id
      JOIN users u ON u.id = o.buyer_id
      WHERE l.seller_id = ${userId}
      ORDER BY o.created_at DESC LIMIT 40`),
    rows<{ id: number; listingId: number; listingTitle: string; listingSlug: string; listingPrice: number; offerPrice: number; status: string; sellerReply: string | null; createdAt: string }>(sql`
      SELECT o.id, o.listing_id AS "listingId", l.title AS "listingTitle", l.slug AS "listingSlug", l.price AS "listingPrice",
             o.offer_price AS "offerPrice", o.status, o.seller_reply AS "sellerReply", o.created_at::text AS "createdAt"
      FROM market_offers o JOIN market_listings l ON l.id = o.listing_id
      WHERE o.buyer_id = ${userId}
      ORDER BY o.created_at DESC LIMIT 40`),
    rows<{
      id: number; orderCode: string; listingTitle: string; listingSlug: string; buyerName: string;
      itemPrice: number; sellerCommission: number; totalPaid: number; deliveryMethod: string; status: string;
      shippingCarrier: string | null; trackingCode: string | null; shippingAddress: string | null; buyerNote: string | null; createdAt: string;
    }>(sql`
      SELECT o.id, o.order_code AS "orderCode", l.title AS "listingTitle", l.slug AS "listingSlug",
             coalesce('@' || u.handle, 'Üye #' || left(u.id::text, 6)) AS "buyerName",
             o.item_price AS "itemPrice", o.seller_commission AS "sellerCommission", o.total_paid AS "totalPaid",
             o.delivery_method AS "deliveryMethod", o.status, o.shipping_carrier AS "shippingCarrier",
             o.tracking_code AS "trackingCode", o.shipping_address AS "shippingAddress", o.buyer_note AS "buyerNote",
             o.created_at::text AS "createdAt"
      FROM market_orders o
      JOIN market_listings l ON l.id = o.listing_id
      JOIN users u ON u.id = o.buyer_id
      WHERE o.seller_id = ${userId}
      ORDER BY o.created_at DESC LIMIT 40`),
    rows<{
      id: number; orderCode: string; listingTitle: string; listingSlug: string; sellerName: string;
      itemPrice: number; buyerProtectionFee: number; shippingFee: number; totalPaid: number; deliveryMethod: string; status: string;
      shippingCarrier: string | null; trackingCode: string | null; hasReview: boolean; createdAt: string;
    }>(sql`
      SELECT o.id, o.order_code AS "orderCode", l.title AS "listingTitle", l.slug AS "listingSlug",
             coalesce('@' || u.handle, 'Üye #' || left(u.id::text, 6)) AS "sellerName",
             o.item_price AS "itemPrice", o.buyer_protection_fee AS "buyerProtectionFee", o.shipping_fee AS "shippingFee",
             o.total_paid AS "totalPaid", o.delivery_method AS "deliveryMethod", o.status,
             o.shipping_carrier AS "shippingCarrier", o.tracking_code AS "trackingCode",
             (r.id IS NOT NULL) AS "hasReview", o.created_at::text AS "createdAt"
      FROM market_orders o
      JOIN market_listings l ON l.id = o.listing_id
      JOIN users u ON u.id = o.seller_id
      LEFT JOIN market_reviews r ON r.order_id = o.id
      WHERE o.buyer_id = ${userId}
      ORDER BY o.created_at DESC LIMIT 40`),
  ]);
  return { myListings, incomingOffers, myOffers, sales, purchases };
}

export async function acceptedOfferForBuyer(listingId: number, buyerId: string) {
  const [row] = await rows<{ offerPrice: number }>(sql`
    SELECT offer_price AS "offerPrice" FROM market_offers
    WHERE listing_id = ${listingId} AND buyer_id = ${buyerId} AND status = 'accepted'
    ORDER BY updated_at DESC LIMIT 1`);
  return row?.offerPrice ?? null;
}

export async function sellerReviews(sellerId: string, limit = 6) {
  return rows<{ id: number; rating: number; comment: string | null; reviewerName: string; createdAt: string }>(sql`
    SELECT r.id, r.rating, r.comment,
           coalesce('@' || u.handle, 'Üye #' || left(u.id::text, 6)) AS "reviewerName",
           r.created_at::text AS "createdAt"
    FROM market_reviews r JOIN users u ON u.id = r.reviewer_id
    WHERE r.seller_id = ${sellerId}
    ORDER BY r.created_at DESC LIMIT ${limit}`);
}
