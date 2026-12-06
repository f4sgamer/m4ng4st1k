/**
 * İkinci el pazarı etkileşim katmanı: ilan bazlı mesajlaşma (iletişim bilgisi maskeli), favoriler,
 * "Arıyorum" alarmları, satıcı takibi ve ilan şikayetleri.
 */
import { sql } from "drizzle-orm";
import { getDb, rows, rowsOn } from "@/db/client";
import { notifyMany, notifyUser } from "./market-notify";
import { adminRemoveListing } from "./market-revenue";
import { MARKET_LIMITS, REPORT_REASONS, TURKEY_CITIES, maskContactInfo, type ReportReason } from "./market-shared";
import { fold, formatPrice, searchTokens } from "./text";

type Res<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const displayName = (alias: string) => sql.raw(`coalesce(nullif(ms_${alias}.shop_name, ''), '@' || ${alias}.handle, 'Üye #' || left(${alias}.id::text, 6))`);

/* ================= MESAJLAŞMA ================= */

export async function openThread(buyerId: string, listingId: number): Promise<Res<{ threadId: number }>> {
  const [l] = await rows<{ id: number; sellerId: string; status: string }>(sql`SELECT id, seller_id AS "sellerId", status FROM market_listings WHERE id = ${listingId}`);
  if (!l || l.status === "removed") return { ok: false, error: "İlan bulunamadı." };
  if (l.sellerId === buyerId) return { ok: false, error: "Kendi ilanına mesaj gönderemezsin." };
  const [t] = await rows<{ id: number }>(sql`
    INSERT INTO market_threads (listing_id, buyer_id, seller_id) VALUES (${l.id}, ${buyerId}, ${l.sellerId})
    ON CONFLICT (listing_id, buyer_id) DO UPDATE SET listing_id = excluded.listing_id
    RETURNING id`);
  return { ok: true, threadId: t.id };
}

export async function sendMessage(userId: string, threadId: number, raw: string): Promise<Res<{ masked: boolean }>> {
  const body = raw.trim().slice(0, 1000);
  if (body.length < 1) return { ok: false, error: "Mesaj boş olamaz." };
  const { text, masked } = maskContactInfo(body);
  const db = await getDb();
  const out = await db.transaction(async (tx): Promise<Res<{ masked: boolean; to: string; title: string; firstToday: boolean }>> => {
    const [t] = await rowsOn<{ id: number; buyerId: string; sellerId: string; title: string }>(tx, sql`
      SELECT t.id, t.buyer_id AS "buyerId", t.seller_id AS "sellerId", l.title
      FROM market_threads t JOIN market_listings l ON l.id = t.listing_id WHERE t.id = ${threadId} FOR UPDATE OF t`);
    if (!t || (t.buyerId !== userId && t.sellerId !== userId)) return { ok: false, error: "Konuşma bulunamadı." };
    const isBuyer = t.buyerId === userId;
    const to = isBuyer ? t.sellerId : t.buyerId;
    // Aynı gün içindeki ilk mesajda e-posta gönderilir; sonrası yalnızca site içi bildirim (spam önleme).
    const [recent] = await rowsOn<{ n: number }>(tx, sql`
      SELECT count(*)::int AS n FROM market_messages WHERE thread_id = ${t.id} AND sender_id = ${userId} AND created_at > now() - interval '12 hours'`);
    await rowsOn(tx, sql`INSERT INTO market_messages (thread_id, sender_id, body, masked) VALUES (${t.id}, ${userId}, ${text}, ${masked}) RETURNING id`);
    await rowsOn(tx, sql`
      UPDATE market_threads SET last_message_at = now(),
        buyer_unread = CASE WHEN ${isBuyer} THEN buyer_unread ELSE buyer_unread + 1 END,
        seller_unread = CASE WHEN ${isBuyer} THEN seller_unread + 1 ELSE seller_unread END
      WHERE id = ${t.id} RETURNING id`);
    return { ok: true, masked, to, title: t.title, firstToday: !recent?.n };
  });
  if (!out.ok) return out;
  if (out.firstToday) {
    await notifyUser(out.to, `“${out.title}” ilanı hakkında yeni mesajın var.`, `/ikinci-el/mesajlar/${threadId}`);
  }
  return { ok: true, masked: out.masked };
}

export async function listThreads(userId: string) {
  return rows<{
    id: number; listingTitle: string; listingSlug: string; listingPrice: number; listingStatus: string; photo: string | null;
    otherName: string; role: "alici" | "satici"; unread: number; lastMessageAt: string; lastBody: string | null;
  }>(sql`
    SELECT t.id, l.title AS "listingTitle", l.slug AS "listingSlug", l.price AS "listingPrice", l.status AS "listingStatus", l.photos[1] AS photo,
      CASE WHEN t.buyer_id = ${userId} THEN ${displayName("us")} ELSE ${displayName("ub")} END AS "otherName",
      CASE WHEN t.buyer_id = ${userId} THEN 'alici' ELSE 'satici' END AS role,
      CASE WHEN t.buyer_id = ${userId} THEN t.buyer_unread ELSE t.seller_unread END AS unread,
      t.last_message_at::text AS "lastMessageAt",
      (SELECT left(m.body, 120) FROM market_messages m WHERE m.thread_id = t.id ORDER BY m.created_at DESC LIMIT 1) AS "lastBody"
    FROM market_threads t
    JOIN market_listings l ON l.id = t.listing_id
    JOIN users ub ON ub.id = t.buyer_id LEFT JOIN market_sellers ms_ub ON ms_ub.user_id = ub.id
    JOIN users us ON us.id = t.seller_id LEFT JOIN market_sellers ms_us ON ms_us.user_id = us.id
    WHERE (t.buyer_id = ${userId} OR t.seller_id = ${userId})
      AND EXISTS (SELECT 1 FROM market_messages m WHERE m.thread_id = t.id)
    ORDER BY t.last_message_at DESC LIMIT 100`);
}

export async function unreadMessageCount(userId: string): Promise<number> {
  const [r] = await rows<{ n: number }>(sql`
    SELECT coalesce(sum(CASE WHEN buyer_id = ${userId} THEN buyer_unread ELSE seller_unread END), 0)::int AS n
    FROM market_threads WHERE buyer_id = ${userId} OR seller_id = ${userId}`);
  return r?.n ?? 0;
}

export async function getThread(userId: string, threadId: number) {
  const [t] = await rows<{
    id: number; listingId: number; listingTitle: string; listingSlug: string; listingPrice: number; listingStatus: string; photo: string | null;
    buyerId: string; sellerId: string; otherName: string; otherKey: string; role: "alici" | "satici";
  }>(sql`
    SELECT t.id, l.id AS "listingId", l.title AS "listingTitle", l.slug AS "listingSlug", l.price AS "listingPrice", l.status AS "listingStatus",
      l.photos[1] AS photo, t.buyer_id AS "buyerId", t.seller_id AS "sellerId",
      CASE WHEN t.buyer_id = ${userId} THEN ${displayName("us")} ELSE ${displayName("ub")} END AS "otherName",
      CASE WHEN t.buyer_id = ${userId} THEN coalesce(us.handle, us.id::text) ELSE coalesce(ub.handle, ub.id::text) END AS "otherKey",
      CASE WHEN t.buyer_id = ${userId} THEN 'alici' ELSE 'satici' END AS role
    FROM market_threads t
    JOIN market_listings l ON l.id = t.listing_id
    JOIN users ub ON ub.id = t.buyer_id LEFT JOIN market_sellers ms_ub ON ms_ub.user_id = ub.id
    JOIN users us ON us.id = t.seller_id LEFT JOIN market_sellers ms_us ON ms_us.user_id = us.id
    WHERE t.id = ${threadId} AND (t.buyer_id = ${userId} OR t.seller_id = ${userId})`);
  if (!t) return null;
  const messages = await rows<{ id: number; mine: boolean; system: boolean; body: string; masked: boolean; createdAt: string }>(sql`
    SELECT id, sender_id = ${userId} AS mine, sender_id IS NULL AS system, body, masked, created_at::text AS "createdAt"
    FROM market_messages WHERE thread_id = ${threadId} ORDER BY created_at ASC, id ASC LIMIT 500`);
  await rows(sql`
    UPDATE market_threads SET
      buyer_unread = CASE WHEN buyer_id = ${userId} THEN 0 ELSE buyer_unread END,
      seller_unread = CASE WHEN seller_id = ${userId} THEN 0 ELSE seller_unread END
    WHERE id = ${threadId} RETURNING id`);
  return { ...t, messages: messages.map((m) => ({ ...m, mine: Boolean(m.mine), system: Boolean(m.system) })) };
}

/* ================= FAVORİLER ================= */

export async function toggleFavorite(userId: string, listingId: number): Promise<Res<{ favorited: boolean }>> {
  const del = await rows(sql`DELETE FROM market_favorites WHERE user_id = ${userId} AND listing_id = ${listingId} RETURNING listing_id`);
  if (del.length) return { ok: true, favorited: false };
  const [l] = await rows<{ sellerId: string; status: string }>(sql`SELECT seller_id AS "sellerId", status FROM market_listings WHERE id = ${listingId}`);
  if (!l || l.status === "removed") return { ok: false, error: "İlan bulunamadı." };
  if (l.sellerId === userId) return { ok: false, error: "Kendi ilanını favoriye ekleyemezsin." };
  await rows(sql`INSERT INTO market_favorites (user_id, listing_id) VALUES (${userId}, ${listingId}) ON CONFLICT DO NOTHING RETURNING listing_id`);
  return { ok: true, favorited: true };
}

export async function isFavorite(userId: string, listingId: number): Promise<boolean> {
  const r = await rows(sql`SELECT 1 FROM market_favorites WHERE user_id = ${userId} AND listing_id = ${listingId}`);
  return r.length > 0;
}

export async function favoriteListings(userId: string) {
  return rows<{ id: number; slug: string; title: string; price: number; previousPrice: number | null; status: string; photo: string | null; city: string }>(sql`
    SELECT m.id, m.slug, m.title, m.price, m.previous_price AS "previousPrice", m.status, m.photos[1] AS photo, m.city
    FROM market_favorites f JOIN market_listings m ON m.id = f.listing_id
    WHERE f.user_id = ${userId} AND m.status <> 'removed'
    ORDER BY (m.status = 'active') DESC, f.created_at DESC LIMIT 100`);
}

/* ================= "ARIYORUM" ALARMLARI ================= */

export async function createSavedSearch(
  userId: string,
  input: { q?: string; seriesId?: number | null; volumeId?: number | null; maxPriceTl?: number | null; city?: string | null },
): Promise<Res> {
  const q = fold(input.q ?? "").slice(0, 80) || null;
  const seriesId = input.seriesId && Number.isInteger(input.seriesId) ? input.seriesId : null;
  const volumeId = input.volumeId && Number.isInteger(input.volumeId) ? input.volumeId : null;
  if (!q && !seriesId && !volumeId) return { ok: false, error: "Aradığın seriyi, cildi veya bir anahtar kelime gir." };
  const maxPrice = input.maxPriceTl && input.maxPriceTl > 0 ? Math.round(input.maxPriceTl * 100) : null;
  const city = input.city && (TURKEY_CITIES as readonly string[]).includes(input.city) ? input.city : null;
  const [cnt] = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM market_saved_searches WHERE user_id = ${userId} AND active`);
  if ((cnt?.n ?? 0) >= 30) return { ok: false, error: "En fazla 30 aktif arama alarmı kurabilirsin." };
  await rows(sql`
    INSERT INTO market_saved_searches (user_id, q, series_id, volume_id, max_price, city)
    VALUES (${userId}, ${q}, ${seriesId}, ${volumeId}, ${maxPrice}, ${city}) RETURNING id`);
  return { ok: true };
}

export async function deleteSavedSearch(userId: string, id: number): Promise<Res> {
  const r = await rows(sql`DELETE FROM market_saved_searches WHERE id = ${id} AND user_id = ${userId} RETURNING id`);
  return r.length ? { ok: true } : { ok: false, error: "Alarm bulunamadı." };
}

export async function savedSearches(userId: string) {
  return rows<{ id: number; q: string | null; seriesTitle: string | null; seriesSlug: string | null; volumeLabel: string | null; maxPrice: number | null; city: string | null; matches: number }>(sql`
    SELECT ss.id, ss.q, se.title AS "seriesTitle", se.slug AS "seriesSlug",
      CASE WHEN v.id IS NOT NULL THEN coalesce(v.label, v.number::text) || '. Cilt' END AS "volumeLabel",
      ss.max_price AS "maxPrice", ss.city,
      (SELECT count(*)::int FROM market_listings m WHERE m.status = 'active' AND NOT m.flagged
        AND (ss.series_id IS NULL OR m.series_id = ss.series_id)
        AND (ss.volume_id IS NULL OR m.volume_id = ss.volume_id)
        AND (ss.max_price IS NULL OR m.price <= ss.max_price)
        AND (ss.city IS NULL OR m.city = ss.city)
        AND (ss.q IS NULL OR m.search_text LIKE '%' || ss.q || '%')) AS matches
    FROM market_saved_searches ss
    LEFT JOIN series se ON se.id = coalesce(ss.series_id, (SELECT series_id FROM volumes WHERE id = ss.volume_id))
    LEFT JOIN volumes v ON v.id = ss.volume_id
    WHERE ss.user_id = ${userId} AND ss.active
    ORDER BY ss.created_at DESC`);
}

/**
 * Yeni yayınlanan ilan için: eşleşen "Arıyorum" alarmlarına ve satıcıyı takip edenlere haber verir.
 * İstek yanıtından sonra (after) çalıştırılır.
 */
export async function onListingPublished(listingId: number) {
  const [l] = await rows<{ id: number; slug: string; title: string; price: number; sellerId: string; seriesId: number | null; volumeId: number | null; city: string; searchText: string; sellerName: string }>(sql`
    SELECT m.id, m.slug, m.title, m.price, m.seller_id AS "sellerId", m.series_id AS "seriesId", m.volume_id AS "volumeId", m.city,
      m.search_text AS "searchText", coalesce(nullif(ms.shop_name, ''), '@' || u.handle, 'Bir satıcı') AS "sellerName"
    FROM market_listings m JOIN users u ON u.id = m.seller_id LEFT JOIN market_sellers ms ON ms.user_id = u.id
    WHERE m.id = ${listingId} AND m.status = 'active'`);
  if (!l) return;
  const hits = await rows<{ id: number; userId: string; q: string | null }>(sql`
    SELECT id, user_id AS "userId", q FROM market_saved_searches
    WHERE active AND user_id <> ${l.sellerId}
      AND (series_id IS NULL OR series_id = ${l.seriesId})
      AND (volume_id IS NULL OR volume_id = ${l.volumeId})
      AND (max_price IS NULL OR max_price >= ${l.price})
      AND (city IS NULL OR city = ${l.city})
      AND (series_id IS NOT NULL OR volume_id IS NOT NULL OR q IS NOT NULL)`);
  const matched = hits.filter((h) => !h.q || searchTokens(h.q).every((t) => l.searchText.includes(t)));
  if (matched.length) {
    await rows(sql`UPDATE market_saved_searches SET last_notified_at = now() WHERE id IN (${sql.join(matched.map((h) => sql`${h.id}`), sql`, `)}) RETURNING id`);
    await notifyMany(matched.map((h) => h.userId), `Aradığın ilan geldi: ${l.title} — ${formatPrice(l.price)} (${l.city})`, `/ikinci-el/${l.slug}`);
  }
  const followers = await rows<{ followerId: string }>(sql`SELECT follower_id AS "followerId" FROM market_seller_follows WHERE seller_id = ${l.sellerId}`);
  const notified = new Set(matched.map((h) => h.userId));
  await notifyMany(
    followers.map((f) => f.followerId).filter((id) => !notified.has(id)),
    `Takip ettiğin ${l.sellerName} yeni ilan verdi: ${l.title} — ${formatPrice(l.price)}`,
    `/ikinci-el/${l.slug}`,
    false,
  );
}

/* ================= SATICI TAKİBİ ================= */

export async function toggleFollowSeller(userId: string, sellerId: string): Promise<Res<{ following: boolean }>> {
  if (userId === sellerId) return { ok: false, error: "Kendini takip edemezsin." };
  const del = await rows(sql`DELETE FROM market_seller_follows WHERE follower_id = ${userId} AND seller_id = ${sellerId} RETURNING seller_id`);
  if (del.length) return { ok: true, following: false };
  const ins = await rows(sql`
    INSERT INTO market_seller_follows (follower_id, seller_id) SELECT ${userId}, id FROM users WHERE id = ${sellerId}
    ON CONFLICT DO NOTHING RETURNING seller_id`);
  return ins.length ? { ok: true, following: true } : { ok: false, error: "Satıcı bulunamadı." };
}

export async function followedSellers(userId: string) {
  return rows<{ sellerId: string; key: string; name: string; active: number; isPro: boolean }>(sql`
    SELECT u.id AS "sellerId", coalesce(u.handle, u.id::text) AS key, ${displayName("u")} AS name,
      (SELECT count(*)::int FROM market_listings m WHERE m.seller_id = u.id AND m.status = 'active') AS active,
      coalesce(ms_u.pro_until > now(), false) AS "isPro"
    FROM market_seller_follows f JOIN users u ON u.id = f.seller_id LEFT JOIN market_sellers ms_u ON ms_u.user_id = u.id
    WHERE f.follower_id = ${userId} ORDER BY f.created_at DESC`);
}

/* ================= ŞİKAYETLER ================= */

export async function reportListing(userId: string, listingId: number, reason: string, details?: string): Promise<Res> {
  if (!Object.hasOwn(REPORT_REASONS, reason)) return { ok: false, error: "Şikayet nedeni seç." };
  const [l] = await rows<{ sellerId: string }>(sql`SELECT seller_id AS "sellerId" FROM market_listings WHERE id = ${listingId} AND status <> 'removed'`);
  if (!l) return { ok: false, error: "İlan bulunamadı." };
  if (l.sellerId === userId) return { ok: false, error: "Kendi ilanını şikayet edemezsin." };
  const ins = await rows(sql`
    INSERT INTO market_reports (listing_id, reporter_id, reason, details)
    VALUES (${listingId}, ${userId}, ${reason as ReportReason}, ${details?.trim().slice(0, 500) || null})
    ON CONFLICT (listing_id, reporter_id) DO NOTHING RETURNING id`);
  if (!ins.length) return { ok: false, error: "Bu ilanı zaten bildirdin; ekibimiz inceliyor." };
  // Eşik aşılırsa ilan yönetici incelemesine kadar gizlenir.
  await rows(sql`
    UPDATE market_listings SET flagged = true WHERE id = ${listingId} AND NOT flagged
      AND (SELECT count(*) FROM market_reports WHERE listing_id = ${listingId} AND status = 'open') >= ${MARKET_LIMITS.reportThreshold}
    RETURNING id`);
  return { ok: true };
}

export async function openReports() {
  return rows<{ listingId: number; slug: string; title: string; seller: string; flagged: boolean; status: string; count: number; reasons: string[]; details: string[] }>(sql`
    SELECT m.id AS "listingId", m.slug, m.title, coalesce('@' || u.handle, u.email) AS seller, m.flagged, m.status,
      count(r.id)::int AS count, array_agg(DISTINCT r.reason) AS reasons,
      array_remove(array_agg(r.details), NULL) AS details
    FROM market_reports r JOIN market_listings m ON m.id = r.listing_id JOIN users u ON u.id = m.seller_id
    WHERE r.status = 'open'
    GROUP BY m.id, u.handle, u.email
    ORDER BY m.flagged DESC, count(r.id) DESC LIMIT 50`);
}

/** Yönetici: şikayeti kapatır; ilan ya yeniden yayına alınır ya da kaldırılır (kullanılmayan öne çıkarma iade edilir). */
export async function closeReports(listingId: number, action: "keep" | "remove"): Promise<Res> {
  if (action === "remove") {
    const r = await adminRemoveListing(listingId, "Şikayet incelemesi");
    return r.ok ? { ok: true } : r;
  }
  await rows(sql`UPDATE market_reports SET status = 'closed' WHERE listing_id = ${listingId} AND status = 'open' RETURNING id`);
  await rows(sql`UPDATE market_listings SET flagged = false, updated_at = now() WHERE id = ${listingId} RETURNING id`);
  return { ok: true };
}
