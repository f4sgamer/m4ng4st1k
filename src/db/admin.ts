import { sql } from "drizzle-orm";
import { rows } from "./client";

export type StoreRow = {
  id: number; slug: string; name: string; homepage: string; active: boolean; fee: number | null; free: number | null; tpl: string | null; interval: number;
  listings: number; matched: number; inStock: number; clicks: number; status: string | null; started: string | null; seen: number | null; updated: number | null; errors: number | null; lastError: string | null; failed7: number;
};
export const adminStores = () => rows<StoreRow>(sql`
  SELECT st.id, st.slug, st.name, st.homepage, st.active, st.shipping_fee AS fee, st.free_shipping_threshold AS free, st.affiliate_template AS tpl, st.min_request_interval_ms AS interval,
    x.listings, x.matched, x."inStock",
    (SELECT count(*)::int FROM click_events c JOIN listings l ON l.id = c.listing_id WHERE l.store_id = st.id AND c.clicked_at > now() - interval '30 days') AS clicks,
    r.status::text, to_char(r.started_at AT TIME ZONE 'Europe/Istanbul', 'DD.MM HH24:MI') AS started, r.items_seen AS seen, r.items_updated AS updated, r.error_count AS errors, r.last_error AS "lastError",
    (SELECT count(*)::int FROM scraper_runs f WHERE f.store_id = st.id AND f.status IN ('failed','partial') AND f.started_at > now() - interval '7 days') AS "failed7"
  FROM stores st
  JOIN LATERAL (SELECT count(*)::int AS listings, count(*) FILTER (WHERE volume_id IS NOT NULL)::int AS matched, count(*) FILTER (WHERE in_stock AND volume_id IS NOT NULL)::int AS "inStock" FROM listings WHERE store_id = st.id) x ON true
  LEFT JOIN LATERAL (SELECT * FROM scraper_runs WHERE store_id = st.id ORDER BY started_at DESC LIMIT 1) r ON true
  ORDER BY st.id`);

export const adminTotals = async () => (await rows<{
  users: number; verified: number; alerts: number; hits: number; clicks: number; clicks7: number;
  partnerClicks: number; partnerClicks7: number; pending: number; mailWait: number; mailFail: number;
  series: number; nosum: number; aiAuto30: number; aiPages30: number;
}>(sql`
  SELECT (SELECT count(*)::int FROM users) AS users, (SELECT count(*)::int FROM users WHERE email_verified_at IS NOT NULL) AS verified,
    (SELECT count(*)::int FROM price_alerts WHERE active) AS alerts, (SELECT count(*)::int FROM price_alerts WHERE hit_price IS NOT NULL) AS hits,
    (SELECT count(*)::int FROM click_events) AS clicks, (SELECT count(*)::int FROM click_events WHERE clicked_at > now() - interval '7 days') AS clicks7,
    (SELECT count(*)::int FROM partner_click_events) AS "partnerClicks", (SELECT count(*)::int FROM partner_click_events WHERE clicked_at > now() - interval '7 days') AS "partnerClicks7",
    (SELECT count(*)::int FROM listings l JOIN publishers p ON p.id = l.publisher_id AND p.allowed WHERE l.match_status = 'pending' AND l.volume_id IS NULL) AS pending,
    (SELECT count(*)::int FROM mail_outbox WHERE status = 'pending') AS "mailWait", (SELECT count(*)::int FROM mail_outbox WHERE status = 'failed') AS "mailFail",
    (SELECT count(*)::int FROM series) AS series, (SELECT count(*)::int FROM series WHERE description IS NULL) AS nosum,
    (SELECT count(*)::int FROM ai_match_logs WHERE undone_at IS NULL AND action IN ('matched', 'created_volume', 'created_series', 'rejected') AND created_at > now() - interval '30 days') AS "aiAuto30",
    (SELECT count(*)::int FROM ai_match_logs WHERE undone_at IS NULL AND action IN ('created_volume', 'created_series') AND created_at > now() - interval '30 days') AS "aiPages30"`))[0];

export type MatchRow = {
  id: number; title: string; publisher: string | null; store: string; url: string; price: number; inStock: boolean;
  candidates: { volumeId: number; title: string; number: number; label: string | null; slug: string; publisher: string; score: number; reasons: string[] | null; price: number | null }[];
};
const base = sql`FROM listings l JOIN stores st ON st.id = l.store_id LEFT JOIN publishers p ON p.id = l.publisher_id WHERE l.match_status = 'pending' AND l.volume_id IS NULL AND coalesce(p.allowed, false)`;
export const PER = 25;

export const adminMatches = (withCandidates: boolean, page: number) => rows<MatchRow & { total: number }>(sql`
  SELECT l.id, l.raw_title AS title, l.raw_publisher AS publisher, st.name AS store, l.url, l.price, l.in_stock AS "inStock", count(*) OVER ()::int AS total,
    coalesce((SELECT json_agg(json_build_object('volumeId', v.id, 'title', s.title, 'number', v.number, 'label', v.label, 'slug', v.slug, 'publisher', sp.name, 'score', m.score, 'reasons', m.reasons,
      'price', (SELECT min(x.price) FROM listings x WHERE x.volume_id = v.id AND x.in_stock)) ORDER BY m.score DESC)
      FROM match_candidates m JOIN volumes v ON v.id = m.volume_id JOIN series s ON s.id = v.series_id JOIN publishers sp ON sp.id = s.publisher_id WHERE m.listing_id = l.id AND m.status = 'pending'), '[]'::json) AS candidates
  ${base} AND ${withCandidates ? sql`` : sql`NOT`} EXISTS (SELECT 1 FROM match_candidates m WHERE m.listing_id = l.id AND m.status = 'pending')
  ORDER BY l.in_stock DESC, l.id LIMIT ${PER} OFFSET ${(page - 1) * PER}`);

/** Sadeleştirilmiş tek liste: önerisi olanlar üstte, arama destekli tüm bekleyen ürünler. */
export const adminPendingUnified = (page: number, q = "") => {
  const esc = q.trim().replace(/[%_\\]/g, "\\$&");
  const filter = esc
    ? sql`AND (l.raw_title ILIKE ${`%${esc}%`} OR coalesce(l.raw_publisher, '') ILIKE ${`%${esc}%`} OR st.name ILIKE ${`%${esc}%`})`
    : sql``;
  return rows<MatchRow & { total: number }>(sql`
    SELECT l.id, l.raw_title AS title, l.raw_publisher AS publisher, st.name AS store, l.url, l.price, l.in_stock AS "inStock", count(*) OVER ()::int AS total,
      coalesce((SELECT json_agg(json_build_object('volumeId', v.id, 'title', s.title, 'number', v.number, 'label', v.label, 'slug', v.slug, 'publisher', sp.name, 'score', m.score, 'reasons', m.reasons,
        'price', (SELECT min(x.price) FROM listings x WHERE x.volume_id = v.id AND x.in_stock)) ORDER BY m.score DESC)
        FROM match_candidates m JOIN volumes v ON v.id = m.volume_id JOIN series s ON s.id = v.series_id JOIN publishers sp ON sp.id = s.publisher_id WHERE m.listing_id = l.id AND m.status = 'pending'), '[]'::json) AS candidates
    ${base} ${filter}
    ORDER BY EXISTS (SELECT 1 FROM match_candidates m WHERE m.listing_id = l.id AND m.status = 'pending') DESC, l.in_stock DESC, l.id DESC
    LIMIT ${PER} OFFSET ${(page - 1) * PER}`);
};

export const adminAiStats = async () =>
  (await rows<{
    pendingTotal: number;
    matched30: number;
    createdPages30: number;
    rejected30: number;
    totalLogs: number;
    lastRunAt: string | null;
  }>(sql`
    SELECT
      (SELECT count(*)::int FROM listings l JOIN publishers p ON p.id = l.publisher_id AND p.allowed WHERE l.match_status = 'pending' AND l.volume_id IS NULL) AS "pendingTotal",
      (SELECT count(*)::int FROM ai_match_logs WHERE undone_at IS NULL AND action = 'matched' AND created_at > now() - interval '30 days') AS "matched30",
      (SELECT count(*)::int FROM ai_match_logs WHERE undone_at IS NULL AND action IN ('created_volume', 'created_series') AND created_at > now() - interval '30 days') AS "createdPages30",
      (SELECT count(*)::int FROM ai_match_logs WHERE undone_at IS NULL AND action = 'rejected' AND created_at > now() - interval '30 days') AS "rejected30",
      (SELECT count(*)::int FROM ai_match_logs WHERE action <> 'skipped') AS "totalLogs",
      (SELECT to_char(last_run_at AT TIME ZONE 'Europe/Istanbul', 'DD.MM.YYYY HH24:MI') FROM ai_settings WHERE id = 1) AS "lastRunAt"`))[0];

export const adminPublishers = () => rows<{ id: number; name: string; slug: string; allowed: boolean; series: number; waiting: number }>(sql`
  SELECT p.id, p.name, p.slug, p.allowed, (SELECT count(*)::int FROM series s WHERE s.publisher_id = p.id) AS series,
    (SELECT count(*)::int FROM listings l WHERE l.publisher_id = p.id AND l.volume_id IS NULL AND l.match_status = 'pending') AS waiting
  FROM publishers p ORDER BY p.allowed DESC, series DESC, p.name`);

export const adminSeries = (q: string, page: number, all = false) => rows<{
  id: number; slug: string; title: string; publisher: string; shelf: string | null; status: string; description: string | null;
  jpStatus: string | null; jpVolumes: number | null; animeNote: string | null; animeResumeVolume: number | null; total: number;
}>(sql`
  SELECT s.id, s.slug, s.title, p.name AS publisher, s.shelf, s.status::text, s.description,
         s.jp_status::text AS "jpStatus", s.jp_volumes AS "jpVolumes", s.anime_note AS "animeNote", s.anime_resume_volume AS "animeResumeVolume",
         count(*) OVER ()::int AS total
  FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed
  WHERE ${q ? sql`s.title ILIKE ${`%${q.replace(/[%_\\]/g, "\\$&")}%`}` : all ? sql`true` : sql`(s.description IS NULL OR s.shelf = 'Diğer')`}
  ORDER BY s.popularity DESC, s.id LIMIT ${PER} OFFSET ${(page - 1) * PER}`);

export const adminSponsoredSlots = () => rows<{
  id: number; storeId: number; store: string; placement: string; active: boolean; starts: string; ends: string;
}>(sql`
  SELECT sp.id, sp.store_id AS "storeId", st.name AS store, sp.placement, sp.active,
         to_char(sp.starts_at AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD') AS starts,
         to_char(sp.ends_at AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD') AS ends
  FROM sponsored_slots sp JOIN stores st ON st.id = sp.store_id ORDER BY sp.id DESC`);

export const adminMails = () => rows<{ id: number; subject: string; status: string; attempts: number; error: string | null; at: string }>(sql`
  SELECT id, subject, status, attempts, error, to_char(created_at AT TIME ZONE 'Europe/Istanbul', 'DD.MM HH24:MI') AS at FROM mail_outbox ORDER BY id DESC LIMIT 20`);

export type AffiliatePartnerRow = {
  id: number;
  slug: string;
  name: string;
  homepage: string;
  searchTemplate: string;
  tagParam: string | null;
  trackingTag: string | null;
  affiliateTemplate: string | null;
  badge: string | null;
  directLink: boolean;
  active: boolean;
  sortOrder: number;
  clicks7: number;
  clicks30: number;
  clicksTotal: number;
};

export const adminAffiliatePartners = () => rows<AffiliatePartnerRow>(sql`
  SELECT ap.id, ap.slug, ap.name, ap.homepage, ap.search_template AS "searchTemplate",
         ap.tag_param AS "tagParam", ap.tracking_tag AS "trackingTag",
         ap.affiliate_template AS "affiliateTemplate", ap.badge,
         ap.direct_link AS "directLink", ap.active, ap.sort_order AS "sortOrder",
         (SELECT count(*)::int FROM partner_click_events c WHERE c.partner_id = ap.id AND c.clicked_at > now() - interval '7 days') AS "clicks7",
         (SELECT count(*)::int FROM partner_click_events c WHERE c.partner_id = ap.id AND c.clicked_at > now() - interval '30 days') AS "clicks30",
         (SELECT count(*)::int FROM partner_click_events c WHERE c.partner_id = ap.id) AS "clicksTotal"
  FROM affiliate_partners ap
  ORDER BY ap.sort_order, ap.id`);

export type AmazonDirectVolumeRow = {
  id: number;
  slug: string;
  seriesTitle: string;
  number: number;
  label: string | null;
  isbn: string | null;
  amazonAsin: string;
};

export async function adminAmazonDirectLinks(limit = 60): Promise<{
  totalLinked: number;
  totalVolumes: number;
  items: AmazonDirectVolumeRow[];
}> {
  const [[counts], items] = await Promise.all([
    rows<{ totalLinked: number; totalVolumes: number }>(sql`
      SELECT
        count(*) FILTER (WHERE v.amazon_asin IS NOT NULL AND btrim(v.amazon_asin) <> '')::int AS "totalLinked",
        count(*)::int AS "totalVolumes"
      FROM volumes v
      JOIN series s ON s.id = v.series_id
      JOIN publishers p ON p.id = s.publisher_id AND p.allowed
    `),
    rows<AmazonDirectVolumeRow>(sql`
      SELECT v.id, v.slug, s.title AS "seriesTitle", v.number, v.label, v.isbn, v.amazon_asin AS "amazonAsin"
      FROM volumes v
      JOIN series s ON s.id = v.series_id
      WHERE v.amazon_asin IS NOT NULL AND btrim(v.amazon_asin) <> ''
      ORDER BY v.id DESC
      LIMIT ${limit}
    `),
  ]);
  return {
    totalLinked: counts?.totalLinked ?? 0,
    totalVolumes: counts?.totalVolumes ?? 0,
    items,
  };
}

/** Yönetim menüsündeki bekleyen iş sayaçları. */
export type AdminCounts = { matches: number; series: number; messages: number; community: number; market: number; stores: number; mails: number };
export const adminCounts = async (): Promise<AdminCounts> => (await rows<AdminCounts>(sql`
  SELECT
    (SELECT count(*)::int FROM listings l JOIN publishers p ON p.id = l.publisher_id AND p.allowed WHERE l.match_status = 'pending' AND l.volume_id IS NULL) AS matches,
    (SELECT count(*)::int FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed WHERE s.description IS NULL OR s.shelf = 'Diğer') AS series,
    (SELECT count(*)::int FROM contact_messages WHERE handled_at IS NULL) AS messages,
    (SELECT count(DISTINCT (target_kind, target_id))::int FROM content_reports WHERE status = 'open') AS community,
    ((SELECT count(*) FROM market_topups WHERE status = 'pending') + (SELECT count(*) FROM market_orders WHERE status = 'disputed')
      + (SELECT count(DISTINCT listing_id) FROM market_reports WHERE status = 'open'))::int AS market,
    (SELECT count(*)::int FROM stores st WHERE st.active AND (SELECT r.status::text FROM scraper_runs r WHERE r.store_id = st.id ORDER BY r.started_at DESC LIMIT 1) = 'failed') AS stores,
    (SELECT count(*)::int FROM mail_outbox WHERE status = 'failed') AS mails`))[0];
