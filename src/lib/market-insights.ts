/** Satıcı profili/dükkan, satıcı istatistikleri, ikinci el fiyat geçmişi ve eksik cilt eşleştirmesi. */
import { cache } from "react";
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";

export type SellerProfile = {
  id: string;
  key: string;
  name: string;
  handle: string | null;
  shelfPublic: boolean;
  isPro: boolean;
  shopBio: string | null;
  onVacation: boolean;
  vacationUntil: string | null;
  vacationNote: string | null;
  bundleMin: number;
  bundlePct: number;
  memberSince: string;
  rating: number | null;
  reviewCount: number;
  sales: number;
  activeListings: number;
  followers: number;
  avgShipHours: number | null;
  disputeRate: number;
  badges: string[];
};

/** Satıcı sayfası: kullanıcı adı veya kullanıcı kimliği ile. */
export const sellerProfile = cache(async (key: string): Promise<SellerProfile | null> => {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key);
  const [p] = await rows<Omit<SellerProfile, "badges">>(sql`
    SELECT u.id, coalesce(u.handle, u.id::text) AS key,
      coalesce(nullif(ms.shop_name, ''), '@' || u.handle, 'Üye #' || left(u.id::text, 6)) AS name,
      u.handle, u.shelf_public AS "shelfPublic",
      coalesce(ms.pro_until > now(), false) AS "isPro",
      CASE WHEN ms.pro_until > now() THEN ms.shop_bio END AS "shopBio",
      coalesce(ms.vacation_until > now(), false) AS "onVacation", ms.vacation_until::text AS "vacationUntil", ms.vacation_note AS "vacationNote",
      coalesce(ms.bundle_min, 0)::int AS "bundleMin", coalesce(ms.bundle_pct, 0)::int AS "bundlePct",
      u.created_at::text AS "memberSince",
      (SELECT round(avg(rating)::numeric, 1)::float FROM market_reviews WHERE seller_id = u.id) AS rating,
      (SELECT count(*)::int FROM market_reviews WHERE seller_id = u.id) AS "reviewCount",
      (SELECT count(*)::int FROM market_orders WHERE seller_id = u.id AND status = 'completed') AS sales,
      (SELECT count(*)::int FROM market_listings WHERE seller_id = u.id AND status = 'active' AND NOT flagged) AS "activeListings",
      (SELECT count(*)::int FROM market_seller_follows WHERE seller_id = u.id) AS followers,
      (SELECT round(avg(extract(epoch FROM shipped_at - created_at) / 3600))::int FROM market_orders WHERE seller_id = u.id AND shipped_at IS NOT NULL) AS "avgShipHours",
      coalesce((SELECT (count(*) FILTER (WHERE status IN ('disputed','refunded')))::float / nullif(count(*), 0) FROM market_orders WHERE seller_id = u.id AND status IN ('completed','disputed','refunded')), 0) AS "disputeRate"
    FROM users u LEFT JOIN market_sellers ms ON ms.user_id = u.id
    WHERE ${isUuid ? sql`u.id = ${key}::uuid` : sql`u.handle = ${key}`}`);
  if (!p) return null;
  return { ...p, badges: sellerBadges(p) };
});

/** Şeffaf ve ölçülebilir satıcı rozetleri (ücretle alınamaz; Pro rozeti ayrıca gösterilir). */
export function sellerBadges(p: Pick<SellerProfile, "sales" | "rating" | "reviewCount" | "avgShipHours" | "disputeRate">): string[] {
  const b: string[] = [];
  if (p.avgShipHours !== null && p.avgShipHours <= 36 && p.sales >= 3) b.push("Hızlı Kargo");
  if (p.sales >= 50) b.push("50+ Satış");
  else if (p.sales >= 10) b.push("10+ Satış");
  if (p.rating !== null && p.rating >= 4.8 && p.reviewCount >= 5) b.push("Çok Beğenilen");
  if (p.sales >= 5 && p.disputeRate === 0) b.push("Sorunsuz Satıcı");
  return b;
}

/** Satıcı istatistikleri (son 30 gün + toplam). Pro kullanıcılar ilan bazlı dönüşümü de görür. */
export async function sellerStats(userId: string) {
  const [t] = await rows<{
    views: number; favorites: number; offers: number; offers30: number; orders30: number; revenue30: number; net30: number;
    commission30: number; completed: number; active: number; acceptRate: number | null;
  }>(sql`
    SELECT
      (SELECT coalesce(sum(views), 0)::int FROM market_listings WHERE seller_id = ${userId} AND status <> 'removed') AS views,
      (SELECT count(*)::int FROM market_favorites f JOIN market_listings m ON m.id = f.listing_id WHERE m.seller_id = ${userId}) AS favorites,
      (SELECT count(*)::int FROM market_offers o JOIN market_listings m ON m.id = o.listing_id WHERE m.seller_id = ${userId} AND o.kind <> 'ozel') AS offers,
      (SELECT count(*)::int FROM market_offers o JOIN market_listings m ON m.id = o.listing_id WHERE m.seller_id = ${userId} AND o.kind <> 'ozel' AND o.created_at > now() - interval '30 days') AS offers30,
      (SELECT count(*)::int FROM market_orders WHERE seller_id = ${userId} AND created_at > now() - interval '30 days' AND status <> 'cancelled') AS orders30,
      (SELECT coalesce(sum(item_price - bundle_discount), 0)::int FROM market_orders WHERE seller_id = ${userId} AND status = 'completed' AND completed_at > now() - interval '30 days') AS revenue30,
      (SELECT coalesce(sum(item_price - bundle_discount - seller_commission), 0)::int FROM market_orders WHERE seller_id = ${userId} AND status = 'completed' AND completed_at > now() - interval '30 days') AS net30,
      (SELECT coalesce(sum(seller_commission), 0)::int FROM market_orders WHERE seller_id = ${userId} AND status = 'completed' AND completed_at > now() - interval '30 days') AS commission30,
      (SELECT count(*)::int FROM market_orders WHERE seller_id = ${userId} AND status = 'completed') AS completed,
      (SELECT count(*)::int FROM market_listings WHERE seller_id = ${userId} AND status = 'active') AS active,
      (SELECT (count(*) FILTER (WHERE o.status IN ('accepted','used')))::float / nullif(count(*) FILTER (WHERE o.status <> 'pending'), 0)
        FROM market_offers o JOIN market_listings m ON m.id = o.listing_id WHERE m.seller_id = ${userId} AND o.kind = 'fiyat') AS "acceptRate"`);
  const perListing = await rows<{ id: number; slug: string; title: string; price: number; status: string; views: number; favorites: number; offers: number; promoted: boolean; ageDays: number }>(sql`
    SELECT m.id, m.slug, m.title, m.price, m.status, m.views,
      (SELECT count(*)::int FROM market_favorites f WHERE f.listing_id = m.id) AS favorites,
      (SELECT count(*)::int FROM market_offers o WHERE o.listing_id = m.id AND o.kind <> 'ozel') AS offers,
      EXISTS (SELECT 1 FROM market_promotions p WHERE p.listing_id = m.id AND p.ends_at > now() AND p.kind <> 'yenile') AS promoted,
      (extract(epoch FROM now() - m.created_at) / 86400)::int AS "ageDays"
    FROM market_listings m WHERE m.seller_id = ${userId} AND m.status IN ('active','reserved','sold')
    ORDER BY m.views DESC LIMIT 100`);
  const daily = await rows<{ day: string; orders: number; revenue: number }>(sql`
    SELECT to_char(d, 'YYYY-MM-DD') AS day,
      (SELECT count(*)::int FROM market_orders o WHERE o.seller_id = ${userId} AND o.status = 'completed' AND o.completed_at::date = d::date) AS orders,
      (SELECT coalesce(sum(o.item_price - o.bundle_discount), 0)::int FROM market_orders o WHERE o.seller_id = ${userId} AND o.status = 'completed' AND o.completed_at::date = d::date) AS revenue
    FROM generate_series(now()::date - 29, now()::date, interval '1 day') d ORDER BY d`);
  return { totals: t, perListing, daily };
}

/** İkinci elde gerçekleşen satış fiyatları (son 180 gün) ve aktif ilan sayısı. */
export async function usedPriceStats(opts: { volumeId?: number; seriesId?: number }) {
  const cond = opts.volumeId ? sql`l.volume_id = ${opts.volumeId} AND NOT l.is_set` : sql`l.series_id = ${opts.seriesId ?? 0}`;
  const [r] = await rows<{ sold: number; avg: number | null; min: number | null; max: number | null; active: number; activeMin: number | null }>(sql`
    SELECT
      (SELECT count(*)::int FROM market_orders o JOIN market_listings l ON l.id = o.listing_id
        WHERE ${cond} AND o.status = 'completed' AND o.completed_at > now() - interval '180 days' AND array_length(o.bundle_listing_ids, 1) IS NULL) AS sold,
      (SELECT round(avg(o.item_price / l.volume_count))::int FROM market_orders o JOIN market_listings l ON l.id = o.listing_id
        WHERE ${cond} AND o.status = 'completed' AND o.completed_at > now() - interval '180 days' AND array_length(o.bundle_listing_ids, 1) IS NULL) AS avg,
      (SELECT min(o.item_price / l.volume_count)::int FROM market_orders o JOIN market_listings l ON l.id = o.listing_id
        WHERE ${cond} AND o.status = 'completed' AND o.completed_at > now() - interval '180 days' AND array_length(o.bundle_listing_ids, 1) IS NULL) AS min,
      (SELECT max(o.item_price / l.volume_count)::int FROM market_orders o JOIN market_listings l ON l.id = o.listing_id
        WHERE ${cond} AND o.status = 'completed' AND o.completed_at > now() - interval '180 days' AND array_length(o.bundle_listing_ids, 1) IS NULL) AS max,
      (SELECT count(*)::int FROM market_listings l WHERE ${cond} AND l.status = 'active' AND NOT l.flagged) AS active,
      (SELECT min(l.price)::int FROM market_listings l WHERE ${cond} AND l.status = 'active' AND NOT l.flagged) AS "activeMin"`);
  return r ?? { sold: 0, avg: null, min: null, max: null, active: 0, activeMin: null };
}

/** Kullanıcının bir seride sahip olmadığı ciltler (kitaplığına göre). */
export async function missingVolumeIds(userId: string, seriesId: number): Promise<{ owned: number; missing: { id: number; number: number; label: string | null }[] }> {
  const vols = await rows<{ id: number; number: number; label: string | null; owned: boolean }>(sql`
    SELECT v.id, v.number, v.label, EXISTS (SELECT 1 FROM collection_items c WHERE c.user_id = ${userId} AND c.volume_id = v.id) AS owned
    FROM volumes v WHERE v.series_id = ${seriesId} ORDER BY v.number`);
  const owned = vols.filter((v) => v.owned).length;
  return { owned, missing: owned ? vols.filter((v) => !v.owned).map(({ id, number, label }) => ({ id, number, label })) : [] };
}

/** Herkese açık raftaki satıcının satıştaki ilan sayısı. */
export async function activeListingCount(userId: string): Promise<number> {
  const [r] = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM market_listings WHERE seller_id = ${userId} AND status = 'active' AND NOT flagged`);
  return r?.n ?? 0;
}

/** Toplu ilan için kullanıcının kitaplığındaki ciltler (zaten yayında olanlar hariç), sıfır fiyatıyla. */
export async function shelfVolumesForBulk(userId: string) {
  return rows<{ volumeId: number; seriesTitle: string; number: number; label: string | null; retailPrice: number | null; coverUrl: string | null; paidPrice: number | null }>(sql`
    SELECT v.id AS "volumeId", s.title AS "seriesTitle", v.number, v.label, c.paid_price AS "paidPrice",
      coalesce('/kapak/' || v.cover_file, CASE WHEN v.cover_url LIKE 'https://img.kitapyurdu.com/%' OR v.cover_url LIKE 'https://i.dr.com.tr/%' THEN v.cover_url END) AS "coverUrl",
      (SELECT min(l.price)::int FROM listings l JOIN stores st ON st.id = l.store_id AND st.active
        WHERE l.volume_id = v.id AND l.in_stock AND l.match_status IN ('auto','approved')) AS "retailPrice"
    FROM collection_items c
    JOIN volumes v ON v.id = c.volume_id
    JOIN series s ON s.id = v.series_id
    WHERE c.user_id = ${userId}
      AND NOT EXISTS (SELECT 1 FROM market_listings m WHERE m.seller_id = ${userId} AND m.volume_id = v.id AND m.status IN ('active','reserved'))
    ORDER BY s.title, v.number
    LIMIT 400`);
}
