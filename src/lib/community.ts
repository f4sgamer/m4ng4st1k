import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { COVER } from "@/db/queries";
import { allow, type User } from "./auth";
import { mailReady } from "./mail";
import { notify, notifyMany } from "./notify";
import { overallRating, type Ratings } from "./community-shared";
import { volumeShort } from "./text";

/* ---------- Yazma izni ve hız sınırı ---------- */

/** Kullanıcı topluluğa yazabilir mi? Sorun varsa kullanıcıya gösterilecek cümleyi döner. */
export function postingProblem(u: User | null): string | null {
  if (!u) return "Yazmak için giriş yapmalısın.";
  if (!u.handle) return "Yazmadan önce Profil Ayarları'ndan bir kullanıcı adı seçmelisin; yazıların bu adla görünür.";
  if (mailReady() && !u.verified) return "Yazmak için önce e-posta adresini doğrulamalısın (spam'e karşı).";
  return null;
}

/** Spam'e karşı sınırlar: 10 dakikada 12, günde 150 içerik; ilk 24 saatteki hesaplar saatte 5. */
export async function rateProblem(userId: string): Promise<string | null> {
  const [u] = await rows<{ fresh: boolean }>(sql`SELECT created_at > now() - interval '1 day' AS fresh FROM users WHERE id = ${userId}`);
  if (u?.fresh && !allow(`yaz-yeni:${userId}`, 5, 60)) return "Yeni hesaplar ilk gün saatte en fazla 5 mesaj yazabilir. Biraz sonra tekrar dene.";
  if (!allow(`yaz:${userId}`, 12, 10) || !allow(`yaz-gun:${userId}`, 150, 1440)) return "Çok hızlı yazıyorsun. Birkaç dakika sonra tekrar dene.";
  return null;
}

/* ---------- Ortak tipler ---------- */

export type AuthorInfo = { userId: string; handle: string; shelfPublic: boolean };

export type PostRow = AuthorInfo & {
  id: number; body: string; spoilerUpTo: number | null; createdAt: string;
  /** Yazarın bu seriden kitaplığında kaç cildi var (null: seriye bağlı değil) */
  ownedInSeries: number | null;
};

export type ReviewRow = AuthorInfo & Ratings & {
  id: number; body: string | null; spoilerUpTo: number | null; createdAt: string; updatedAt: string;
  owned: boolean; read: boolean; helpful: number; voted: boolean; overall: number | null; replies: PostRow[];
};

export type ReviewSummary = {
  count: number; withText: number; overall: number | null;
  rTranslation: number | null; rPrint: number | null; rCover: number | null; rValue: number | null;
};

/** Okuyucunun bu seride okundu işaretlediği en yüksek cilt numarası. */
export async function readUpTo(viewerId: string | null | undefined, seriesId: number): Promise<number> {
  if (!viewerId) return 0;
  const [r] = await rows<{ n: number | null }>(sql`
    SELECT max(v.number)::int AS n FROM collection_items c JOIN volumes v ON v.id = c.volume_id
    WHERE c.user_id = ${viewerId} AND c.read AND v.series_id = ${seriesId}`);
  return r?.n ?? 0;
}

/* ---------- Cilt incelemeleri ---------- */

export async function reviewSummary(volumeId: number): Promise<ReviewSummary> {
  const [r] = await rows<ReviewSummary & { o: number | null }>(sql`
    SELECT count(*)::int AS count,
           count(*) FILTER (WHERE r.body IS NOT NULL)::int AS "withText",
           round(avg(r.r_translation), 1)::float AS "rTranslation",
           round(avg(r.r_print), 1)::float AS "rPrint",
           round(avg(r.r_cover), 1)::float AS "rCover",
           round(avg(r.r_value), 1)::float AS "rValue",
           round(avg((coalesce(r.r_translation,0) + coalesce(r.r_print,0) + coalesce(r.r_cover,0) + coalesce(r.r_value,0))::numeric
             / nullif(num_nonnulls(r.r_translation, r.r_print, r.r_cover, r.r_value), 0)), 1)::float AS o
    FROM volume_reviews r JOIN users u ON u.id = r.user_id
    WHERE r.volume_id = ${volumeId} AND NOT r.hidden AND u.handle IS NOT NULL`);
  return { ...r, overall: r?.o ?? null };
}

const POST_COLS = sql`p.id, p.user_id AS "userId", u.handle, u.shelf_public AS "shelfPublic", p.body, p.spoiler_up_to AS "spoilerUpTo", p.created_at::text AS "createdAt"`;

export async function reviewsForVolume(volumeId: number, viewerId?: string | null): Promise<ReviewRow[]> {
  const list = await rows<Omit<ReviewRow, "replies" | "overall">>(sql`
    SELECT r.id, r.user_id AS "userId", u.handle, u.shelf_public AS "shelfPublic",
           r.r_translation AS "rTranslation", r.r_print AS "rPrint", r.r_cover AS "rCover", r.r_value AS "rValue",
           r.body, r.spoiler_up_to AS "spoilerUpTo", r.created_at::text AS "createdAt", r.updated_at::text AS "updatedAt",
           c.user_id IS NOT NULL AS owned, coalesce(c.read, false) AS read,
           (SELECT count(*)::int FROM review_votes rv WHERE rv.review_id = r.id) AS helpful,
           ${viewerId ? sql`EXISTS (SELECT 1 FROM review_votes rv WHERE rv.review_id = r.id AND rv.user_id = ${viewerId})` : sql`false`} AS voted
    FROM volume_reviews r
    JOIN users u ON u.id = r.user_id
    LEFT JOIN collection_items c ON c.user_id = r.user_id AND c.volume_id = r.volume_id
    WHERE r.volume_id = ${volumeId} AND NOT r.hidden AND u.handle IS NOT NULL
    ORDER BY helpful DESC, (r.body IS NOT NULL) DESC, r.created_at DESC
    LIMIT 60`);
  if (!list.length) return [];
  const ids = list.map((r) => r.id);
  const replies = await rows<PostRow & { reviewId: number }>(sql`
    SELECT ${POST_COLS}, p.review_id AS "reviewId", NULL::int AS "ownedInSeries"
    FROM posts p JOIN users u ON u.id = p.user_id
    WHERE p.review_id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}) AND NOT p.hidden AND u.handle IS NOT NULL
    ORDER BY p.created_at`);
  return list.map((r) => ({ ...r, overall: overallRating(r), replies: replies.filter((p) => p.reviewId === r.id) }));
}

export type MyReview = Ratings & { id: number; body: string | null; spoilerUpTo: number | null };
export async function myReview(userId: string, volumeId: number): Promise<MyReview | null> {
  const [r] = await rows<MyReview>(sql`
    SELECT id, r_translation AS "rTranslation", r_print AS "rPrint", r_cover AS "rCover", r_value AS "rValue", body, spoiler_up_to AS "spoilerUpTo"
    FROM volume_reviews WHERE user_id = ${userId} AND volume_id = ${volumeId}`);
  return r ?? null;
}

/** Bu cilt kaç kişinin kitaplığında (yalnızca sayı; kim olduğu gösterilmez). */
export async function ownersCount(volumeId: number): Promise<number> {
  const [r] = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM collection_items WHERE volume_id = ${volumeId}`);
  return r?.n ?? 0;
}

/** Faydalı oyu; yazar bildirim alır (okunmamış aynı bildirim varsa yenisi eklenmez). */
export async function setHelpful(userId: string, reviewId: number, on: boolean): Promise<{ count: number; voted: boolean } | null> {
  const [r] = await rows<{ authorId: string; slug: string; name: string }>(sql`
    SELECT r.user_id AS "authorId", v.slug, s.title || ' ' || v.number AS name
    FROM volume_reviews r JOIN volumes v ON v.id = r.volume_id JOIN series s ON s.id = v.series_id
    WHERE r.id = ${reviewId} AND NOT r.hidden`);
  if (!r || r.authorId === userId) return null;
  if (on) {
    const added = await rows(sql`INSERT INTO review_votes (review_id, user_id) VALUES (${reviewId}, ${userId}) ON CONFLICT DO NOTHING RETURNING review_id`);
    if (added.length) await notify(r.authorId, "helpful", `${r.name}. cilt incelemen faydalı bulundu 👍`, `/manga/${r.slug}#inceleme-${reviewId}`, { actorId: userId });
  } else {
    await rows(sql`DELETE FROM review_votes WHERE review_id = ${reviewId} AND user_id = ${userId} RETURNING review_id`);
  }
  const [c] = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM review_votes WHERE review_id = ${reviewId}`);
  return { count: c?.n ?? 0, voted: on };
}

/* ---------- Tartışma başlıkları ---------- */

export type ThreadRow = {
  id: number; kind: string; title: string; seriesSlug: string; seriesTitle: string;
  volumeSlug: string | null; volumeNumber: number | null; volumeLabel: string | null;
  handle: string | null; shelfPublic: boolean; postCount: number; lastPostAt: string; createdAt: string;
  pinned: boolean; locked: boolean; spoilerUpTo: number | null;
};

const THREAD_COLS = sql`
  t.id, t.kind, t.title, s.slug AS "seriesSlug", s.title AS "seriesTitle",
  v.slug AS "volumeSlug", v.number AS "volumeNumber", v.label AS "volumeLabel",
  u.handle, coalesce(u.shelf_public, false) AS "shelfPublic", t.post_count AS "postCount",
  t.last_post_at::text AS "lastPostAt", t.created_at::text AS "createdAt", t.pinned, t.locked, t.spoiler_up_to AS "spoilerUpTo"`;
const THREAD_FROM = sql`threads t JOIN series s ON s.id = t.series_id LEFT JOIN volumes v ON v.id = t.volume_id LEFT JOIN users u ON u.id = t.user_id`;

export const threadsForSeries = (seriesId: number, limit = 50) => rows<ThreadRow>(sql`
  SELECT ${THREAD_COLS} FROM ${THREAD_FROM}
  WHERE t.series_id = ${seriesId} AND NOT t.hidden
  ORDER BY t.pinned DESC, t.last_post_at DESC LIMIT ${limit}`);

export const threadsForVolume = (volumeId: number, limit = 10) => rows<ThreadRow>(sql`
  SELECT ${THREAD_COLS} FROM ${THREAD_FROM}
  WHERE t.volume_id = ${volumeId} AND NOT t.hidden
  ORDER BY (t.kind = 'release') DESC, t.last_post_at DESC LIMIT ${limit}`);

export const recentThreads = (limit = 20) => rows<ThreadRow>(sql`
  SELECT ${THREAD_COLS} FROM ${THREAD_FROM}
  WHERE NOT t.hidden AND (t.post_count > 0 OR t.kind <> 'release')
  ORDER BY t.last_post_at DESC LIMIT ${limit}`);

export type ThreadDetail = ThreadRow & { seriesId: number; volumeId: number | null; userId: string | null; body: string | null; hidden: boolean };
export async function getThread(id: number): Promise<ThreadDetail | null> {
  if (!Number.isInteger(id) || id <= 0 || id > 2_147_483_647) return null;
  const [t] = await rows<ThreadDetail>(sql`
    SELECT ${THREAD_COLS}, t.series_id AS "seriesId", t.volume_id AS "volumeId", t.user_id AS "userId", t.body, t.hidden
    FROM ${THREAD_FROM} WHERE t.id = ${id}`);
  return t ?? null;
}

export const postsForThread = (threadId: number, seriesId: number) => rows<PostRow>(sql`
  SELECT ${POST_COLS},
         (SELECT count(*)::int FROM collection_items c JOIN volumes v ON v.id = c.volume_id WHERE c.user_id = p.user_id AND v.series_id = ${seriesId}) AS "ownedInSeries"
  FROM posts p JOIN users u ON u.id = p.user_id
  WHERE p.thread_id = ${threadId} AND NOT p.hidden AND u.handle IS NOT NULL
  ORDER BY p.created_at LIMIT 500`);

export const newsComments = (newsId: number) => rows<PostRow>(sql`
  SELECT ${POST_COLS}, NULL::int AS "ownedInSeries"
  FROM posts p JOIN users u ON u.id = p.user_id
  WHERE p.news_id = ${newsId} AND NOT p.hidden AND u.handle IS NOT NULL
  ORDER BY p.created_at LIMIT 300`);

export async function createThread(input: {
  userId: string | null; seriesId: number; volumeId?: number | null; kind: string; title: string; body: string | null; spoilerUpTo: number | null; pinned?: boolean;
}): Promise<number> {
  const [t] = await rows<{ id: number }>(sql`
    INSERT INTO threads (series_id, volume_id, user_id, kind, title, body, spoiler_up_to, pinned)
    VALUES (${input.seriesId}, ${input.volumeId ?? null}, ${input.userId}, ${input.kind}, ${input.title}, ${input.body}, ${input.spoilerUpTo}, ${input.pinned ?? false})
    RETURNING id`);
  return t.id;
}

/** Yorum ekler, başlık sayaçlarını günceller ve ilgili kişilere bildirim gönderir. Yeni yorumun bağlantısını döner. */
export async function addPost(
  user: { id: string; handle: string },
  target: { threadId: number } | { newsId: number } | { reviewId: number },
  body: string,
  spoilerUpTo: number | null,
): Promise<string | null> {
  const threadId = "threadId" in target ? target.threadId : null;
  const newsId = "newsId" in target ? target.newsId : null;
  const reviewId = "reviewId" in target ? target.reviewId : null;
  const [p] = await rows<{ id: number }>(sql`
    INSERT INTO posts (user_id, thread_id, news_id, review_id, body, spoiler_up_to)
    VALUES (${user.id}, ${threadId}, ${newsId}, ${reviewId}, ${body}, ${spoilerUpTo}) RETURNING id`);
  const who = `@${user.handle}`;

  if (threadId) {
    const [t] = await rows<{ userId: string | null; title: string }>(sql`
      UPDATE threads SET post_count = post_count + 1, last_post_at = now() WHERE id = ${threadId}
      RETURNING user_id AS "userId", title`);
    const href = `/tartisma/${threadId}#yorum-${p.id}`;
    const others = await rows<{ userId: string }>(sql`
      SELECT DISTINCT user_id AS "userId" FROM posts WHERE thread_id = ${threadId} AND user_id <> ${user.id} AND NOT hidden LIMIT 15`);
    if (t?.userId) await notify(t.userId, "reply_thread", `${who} "${t.title}" başlığına cevap yazdı`, href, { actorId: user.id, mailSubject: `Başlığına yeni cevap: ${t.title}`.slice(0, 120) });
    await notifyMany(others.map((o) => o.userId).filter((id) => id !== t?.userId), "reply_thread", `${who} yazdığın "${t?.title ?? "başlık"}" tartışmasına katıldı`, `/tartisma/${threadId}`, { actorId: user.id });
    return href;
  }
  if (reviewId) {
    const [r] = await rows<{ userId: string; slug: string; name: string }>(sql`
      SELECT r.user_id AS "userId", v.slug, s.title || ' ' || v.number AS name
      FROM volume_reviews r JOIN volumes v ON v.id = r.volume_id JOIN series s ON s.id = v.series_id WHERE r.id = ${reviewId}`);
    const href = r ? `/manga/${r.slug}#inceleme-${reviewId}` : null;
    if (r) await notify(r.userId, "reply_review", `${who}, ${r.name}. cilt incelemene cevap yazdı`, href, { actorId: user.id, mailSubject: "İncelemene yeni cevap" });
    return href;
  }
  if (newsId) {
    const [n] = await rows<{ slug: string }>(sql`SELECT slug FROM news_items WHERE id = ${newsId}`);
    if (!n) return null;
    const href = `/haberler/${n.slug}#yorum-${p.id}`;
    const others = await rows<{ userId: string }>(sql`
      SELECT DISTINCT user_id AS "userId" FROM posts WHERE news_id = ${newsId} AND user_id <> ${user.id} AND NOT hidden LIMIT 15`);
    await notifyMany(others.map((o) => o.userId), "reply_news", `${who} yorum yaptığın habere yazdı`, `/haberler/${n.slug}`, { actorId: user.id });
    return href;
  }
  return null;
}

/* ---------- Sahiplerine sor ---------- */

/** Soruyu, cildi kitaplığında tutan (okumuş olanlara öncelik verilerek) en fazla 8 kişiye bildirir. Kaç kişiye gittiğini döner. */
export async function notifyOwners(asker: { id: string; handle: string }, volumeId: number, threadId: number, title: string): Promise<number> {
  const owners = await rows<{ userId: string }>(sql`
    SELECT c.user_id AS "userId" FROM collection_items c JOIN users u ON u.id = c.user_id
    WHERE c.volume_id = ${volumeId} AND c.user_id <> ${asker.id} AND u.handle IS NOT NULL
    ORDER BY c.read DESC, random() LIMIT 8`);
  await notifyMany(owners.map((o) => o.userId), "question", `@${asker.handle} kitaplığındaki bir cilt hakkında soruyor: "${title}"`, `/tartisma/${threadId}`, {
    actorId: asker.id,
    mailSubject: "Kitaplığındaki bir cilt hakkında soru var",
  });
  return owners.length;
}

/* ---------- Çıkış günü başlıkları ---------- */

/**
 * Son 7 günde çıkan her cilt için bir "çıkış günü" başlığı açar (zaten varsa dokunmaz)
 * ve yalnızca yeni açılanlar için seriyi takip edenlere bildirim gönderir.
 */
export async function ensureReleaseThreads(): Promise<number> {
  const due = await rows<{ volumeId: number; seriesId: number; title: string; number: number; label: string | null; publisher: string }>(sql`
    SELECT v.id AS "volumeId", v.series_id AS "seriesId", s.title, v.number, v.label, p.name AS publisher
    FROM volumes v JOIN series s ON s.id = v.series_id JOIN publishers p ON p.id = s.publisher_id
    WHERE v.release_date BETWEEN current_date - 7 AND current_date
      AND NOT EXISTS (SELECT 1 FROM threads t WHERE t.volume_id = v.id AND t.kind = 'release')
    ORDER BY v.release_date DESC LIMIT 60`);
  let made = 0;
  for (const d of due) {
    const vol = volumeShort(d.number, d.label);
    const title = `${d.title} ${vol} çıktı: baskı ve çeviri yorumları`;
    const body = `${d.publisher} baskısıyla ${d.title} ${vol} raflarda! Eline geçtiyse baskı, kâğıt ve çeviri hakkında ilk izlenimlerini yaz. Bölüm içeriğinden bahsedeceksen spoiler seçeneğini işaretlemeyi unutma.`;
    const [t] = await rows<{ id: number }>(sql`
      INSERT INTO threads (series_id, volume_id, kind, title, body, spoiler_up_to)
      VALUES (${d.seriesId}, ${d.volumeId}, 'release', ${title}, ${body}, NULL)
      ON CONFLICT (volume_id) WHERE kind = 'release' DO NOTHING RETURNING id`);
    if (!t) continue;
    made++;
    const fans = await rows<{ userId: string }>(sql`SELECT user_id AS "userId" FROM favorites WHERE series_id = ${d.seriesId} LIMIT 2000`);
    await notifyMany(fans.map((f) => f.userId), "release", `${d.title} ${vol} çıktı — çıkış günü tartışması başladı`, `/tartisma/${t.id}`);
  }
  return made;
}

/* ---------- Şikâyet ve moderasyon ---------- */

export type ReportTarget = "review" | "post" | "thread";
export const isReportTarget = (v: unknown): v is ReportTarget => v === "review" || v === "post" || v === "thread";

const TABLE: Record<ReportTarget, ReturnType<typeof sql>> = {
  review: sql`volume_reviews`,
  post: sql`posts`,
  thread: sql`threads`,
};

export async function fileReport(reporterId: string, kind: ReportTarget, id: number, reason: string, details: string | null): Promise<boolean> {
  const [exists] = await rows<{ x: number }>(sql`SELECT 1 AS x FROM ${TABLE[kind]} WHERE id = ${id}`);
  if (!exists) return false;
  await rows(sql`
    INSERT INTO content_reports (reporter_id, target_kind, target_id, reason, details)
    VALUES (${reporterId}, ${kind}, ${id}, ${reason}, ${details}) ON CONFLICT DO NOTHING RETURNING id`);
  return true;
}

export type OpenReport = {
  kind: ReportTarget; targetId: number; reports: number; reasons: string[]; details: string[]; firstAt: string;
  body: string | null; authorHandle: string | null; authorId: string | null; href: string | null; hidden: boolean;
};

/** Açık şikâyetler, içerik başına gruplanmış (en çok şikâyet alan önce). */
export async function openReports(): Promise<OpenReport[]> {
  return rows<OpenReport>(sql`
    WITH g AS (
      SELECT target_kind AS kind, target_id AS "targetId", count(*)::int AS reports,
             array_agg(DISTINCT reason) AS reasons, array_remove(array_agg(details), NULL) AS details, min(created_at)::text AS "firstAt"
      FROM content_reports WHERE status = 'open' GROUP BY target_kind, target_id
    )
    SELECT g.*,
      coalesce(r.body, p.body, t.title || coalesce(E'\n' || t.body, '')) AS body,
      u.handle AS "authorHandle", u.id AS "authorId",
      coalesce(r.hidden, p.hidden, t.hidden, false) AS hidden,
      CASE g.kind
        WHEN 'review' THEN '/manga/' || rv.slug || '#inceleme-' || r.id
        WHEN 'thread' THEN '/tartisma/' || t.id
        ELSE coalesce('/tartisma/' || p.thread_id || '#yorum-' || p.id, '/haberler/' || n.slug || '#yorum-' || p.id, '/manga/' || pv.slug || '#inceleme-' || p.review_id)
      END AS href
    FROM g
    LEFT JOIN volume_reviews r ON g.kind = 'review' AND r.id = g."targetId"
    LEFT JOIN volumes rv ON rv.id = r.volume_id
    LEFT JOIN posts p ON g.kind = 'post' AND p.id = g."targetId"
    LEFT JOIN news_items n ON n.id = p.news_id
    LEFT JOIN volume_reviews pr ON pr.id = p.review_id
    LEFT JOIN volumes pv ON pv.id = pr.volume_id
    LEFT JOIN threads t ON g.kind = 'thread' AND t.id = g."targetId"
    LEFT JOIN users u ON u.id = coalesce(r.user_id, p.user_id, t.user_id)
    ORDER BY g.reports DESC, g."firstAt" LIMIT 200`);
}

/** İçeriği gizler (ya da geri açar) ve o içeriğe ait açık şikâyetleri kapatır. Gizlenen içeriğin yazarına bilgi verilir. */
export async function moderateContent(adminId: string, kind: ReportTarget, id: number, action: "remove" | "dismiss" | "restore") {
  if (action !== "dismiss") {
    const [row] = await rows<{ userId: string | null }>(sql`
      UPDATE ${TABLE[kind]} SET hidden = ${action === "remove"} WHERE id = ${id} RETURNING user_id AS "userId"`);
    if (action === "remove" && row?.userId) {
      await notify(row.userId, "moderation", "Bir mesajın topluluk kurallarına aykırı bulunduğu için yayından kaldırıldı. İtiraz için bize yazabilirsin.", "/topluluk/kurallar");
    }
    if (kind === "post") {
      await rows(sql`
        UPDATE threads t SET post_count = (SELECT count(*) FROM posts p WHERE p.thread_id = t.id AND NOT p.hidden)
        WHERE t.id = (SELECT thread_id FROM posts WHERE id = ${id}) RETURNING t.id`);
    }
  }
  await rows(sql`
    UPDATE content_reports SET status = ${action === "dismiss" ? "dismissed" : "removed"}, handled_by = ${adminId}, handled_at = now()
    WHERE target_kind = ${kind} AND target_id = ${id} AND status = 'open' RETURNING id`);
}

export async function setThreadFlags(id: number, flags: { pinned?: boolean; locked?: boolean; hidden?: boolean }) {
  if (flags.pinned !== undefined) await rows(sql`UPDATE threads SET pinned = ${flags.pinned} WHERE id = ${id} RETURNING id`);
  if (flags.locked !== undefined) await rows(sql`UPDATE threads SET locked = ${flags.locked} WHERE id = ${id} RETURNING id`);
  if (flags.hidden !== undefined) await rows(sql`UPDATE threads SET hidden = ${flags.hidden} WHERE id = ${id} RETURNING id`);
}

export async function moderationStats() {
  const [r] = await rows<{ open: number; reviews: number; posts: number; threads: number; week: number }>(sql`
    SELECT (SELECT count(DISTINCT (target_kind, target_id))::int FROM content_reports WHERE status = 'open') AS open,
           (SELECT count(*)::int FROM volume_reviews WHERE NOT hidden) AS reviews,
           (SELECT count(*)::int FROM posts WHERE NOT hidden) AS posts,
           (SELECT count(*)::int FROM threads WHERE NOT hidden) AS threads,
           (SELECT count(*)::int FROM posts WHERE created_at > now() - interval '7 days') +
           (SELECT count(*)::int FROM volume_reviews WHERE created_at > now() - interval '7 days') AS week`);
  return r;
}

/* ---------- Topluluk merkezi ---------- */

export type RecentReview = {
  id: number; handle: string; shelfPublic: boolean; body: string | null; spoilerUpTo: number | null; overall: number | null; createdAt: string;
  volumeSlug: string; volumeNumber: number; volumeLabel: string | null; seriesTitle: string; seriesId: number; coverUrl: string | null; helpful: number;
};

export const recentReviews = (limit = 12) => rows<RecentReview>(sql`
  SELECT r.id, u.handle, u.shelf_public AS "shelfPublic", r.body, r.spoiler_up_to AS "spoilerUpTo", r.created_at::text AS "createdAt",
         round(((coalesce(r.r_translation,0) + coalesce(r.r_print,0) + coalesce(r.r_cover,0) + coalesce(r.r_value,0))::numeric
           / nullif(num_nonnulls(r.r_translation, r.r_print, r.r_cover, r.r_value), 0)), 1)::float AS overall,
         v.slug AS "volumeSlug", v.number AS "volumeNumber", v.label AS "volumeLabel", s.title AS "seriesTitle", s.id AS "seriesId",
         ${COVER} AS "coverUrl", (SELECT count(*)::int FROM review_votes rv WHERE rv.review_id = r.id) AS helpful
  FROM volume_reviews r JOIN users u ON u.id = r.user_id JOIN volumes v ON v.id = r.volume_id JOIN series s ON s.id = v.series_id
  WHERE NOT r.hidden AND u.handle IS NOT NULL
  ORDER BY r.created_at DESC LIMIT ${limit}`);

export type TopContributor = { handle: string; shelfPublic: boolean; reviews: number; posts: number; helpful: number };
/** Son 90 günün en faydalı katılımcıları (faydalı oy ağırlıklı; sayıya göre değil). */
export const topContributors = (limit = 8) => rows<TopContributor>(sql`
  WITH rv AS (
    SELECT r.user_id, count(DISTINCT r.id)::int AS reviews, count(v.review_id)::int AS helpful
    FROM volume_reviews r LEFT JOIN review_votes v ON v.review_id = r.id
    WHERE NOT r.hidden AND r.created_at > now() - interval '90 days' GROUP BY r.user_id
  ), ps AS (
    SELECT user_id, count(*)::int AS posts FROM posts WHERE NOT hidden AND created_at > now() - interval '90 days' GROUP BY user_id
  )
  SELECT u.handle, u.shelf_public AS "shelfPublic", coalesce(rv.reviews, 0) AS reviews, coalesce(ps.posts, 0) AS posts, coalesce(rv.helpful, 0) AS helpful
  FROM users u LEFT JOIN rv ON rv.user_id = u.id LEFT JOIN ps ON ps.user_id = u.id
  WHERE u.handle IS NOT NULL AND (rv.user_id IS NOT NULL OR ps.user_id IS NOT NULL)
  ORDER BY coalesce(rv.helpful, 0) * 3 + coalesce(rv.reviews, 0) * 2 + least(coalesce(ps.posts, 0), 30) DESC
  LIMIT ${limit}`);

export async function clubThread(): Promise<ThreadRow | null> {
  const [t] = await rows<ThreadRow>(sql`
    SELECT ${THREAD_COLS} FROM ${THREAD_FROM} WHERE t.kind = 'club' AND NOT t.hidden ORDER BY t.created_at DESC LIMIT 1`);
  return t ?? null;
}

/* ---------- Takip akışı ---------- */

export type FeedItem = {
  kind: "added" | "review" | "thread" | "post";
  handle: string; at: string;
  seriesSlug: string; seriesTitle: string; seriesId: number;
  volumeSlug: string | null; fromNo: number | null; toNo: number | null; count: number;
  coverUrl: string | null; body: string | null; spoilerUpTo: number | null; overall: number | null;
  threadId: number | null; threadTitle: string | null; refId: number | null;
};

/** Takip edilen (rafı hâlâ herkese açık) kullanıcıların son 60 gündeki etkinliği. */
export const followFeed = (userId: string, limit = 60) => rows<FeedItem>(sql`
  WITH f AS (
    SELECT u.id, u.handle FROM shelf_follows sf JOIN users u ON u.id = sf.followed_user_id
    WHERE sf.follower_id = ${userId} AND u.shelf_public AND u.handle IS NOT NULL
  )
  SELECT * FROM (
    SELECT 'added' AS kind, f.handle, max(c.created_at)::text AS at, s.slug AS "seriesSlug", s.title AS "seriesTitle", s.id AS "seriesId",
           (array_agg(v.slug ORDER BY v.number))[1] AS "volumeSlug", min(v.number)::int AS "fromNo", max(v.number)::int AS "toNo", count(*)::int AS count,
           (array_agg(${COVER} ORDER BY (${COVER}) IS NULL, v.number DESC))[1] AS "coverUrl",
           NULL::text AS body, NULL::int AS "spoilerUpTo", NULL::float AS overall, NULL::int AS "threadId", NULL::text AS "threadTitle", NULL::int AS "refId"
    FROM collection_items c JOIN f ON f.id = c.user_id JOIN volumes v ON v.id = c.volume_id JOIN series s ON s.id = v.series_id
    WHERE c.created_at > now() - interval '60 days'
    GROUP BY f.handle, s.slug, s.title, s.id, date_trunc('day', c.created_at)
    UNION ALL
    SELECT 'review', f.handle, r.created_at::text, s.slug, s.title, s.id, v.slug, v.number, v.number, 1, ${COVER},
           r.body, r.spoiler_up_to,
           round(((coalesce(r.r_translation,0) + coalesce(r.r_print,0) + coalesce(r.r_cover,0) + coalesce(r.r_value,0))::numeric
             / nullif(num_nonnulls(r.r_translation, r.r_print, r.r_cover, r.r_value), 0)), 1)::float,
           NULL, NULL, r.id
    FROM volume_reviews r JOIN f ON f.id = r.user_id JOIN volumes v ON v.id = r.volume_id JOIN series s ON s.id = v.series_id
    WHERE NOT r.hidden AND r.created_at > now() - interval '60 days'
    UNION ALL
    SELECT 'thread', f.handle, t.created_at::text, s.slug, s.title, s.id, NULL, NULL, NULL, 1, NULL,
           t.body, t.spoiler_up_to, NULL, t.id, t.title, t.id
    FROM threads t JOIN f ON f.id = t.user_id JOIN series s ON s.id = t.series_id
    WHERE NOT t.hidden AND t.created_at > now() - interval '60 days'
    UNION ALL
    SELECT 'post', f.handle, p.created_at::text, s.slug, s.title, s.id, NULL, NULL, NULL, 1, NULL,
           p.body, p.spoiler_up_to, NULL, t.id, t.title, p.id
    FROM posts p JOIN f ON f.id = p.user_id JOIN threads t ON t.id = p.thread_id JOIN series s ON s.id = t.series_id
    WHERE NOT p.hidden AND NOT t.hidden AND p.created_at > now() - interval '60 days'
  ) x ORDER BY at DESC LIMIT ${limit}`);

/** Okuyucunun akıştaki her seri için okuma ilerlemesi (spoiler kalkanı için). */
export async function readMap(userId: string, seriesIds: number[]): Promise<Record<number, number>> {
  if (!seriesIds.length) return {};
  const list = await rows<{ seriesId: number; n: number }>(sql`
    SELECT v.series_id AS "seriesId", max(v.number)::int AS n FROM collection_items c JOIN volumes v ON v.id = c.volume_id
    WHERE c.user_id = ${userId} AND c.read AND v.series_id IN (${sql.join([...new Set(seriesIds)].map((i) => sql`${i}`), sql`, `)})
    GROUP BY v.series_id`);
  return Object.fromEntries(list.map((r) => [r.seriesId, r.n]));
}

export type ShelfMatch = { handle: string; common: number; owned: number; followers: number; sample: string[] };
/** Senin serilerini toplayan, henüz takip etmediğin herkese açık raflar (ortak seri sayısına göre). */
export const shelvesLikeMine = (userId: string, limit = 6) => rows<ShelfMatch>(sql`
  WITH mine AS (
    SELECT DISTINCT v.series_id FROM collection_items c JOIN volumes v ON v.id = c.volume_id WHERE c.user_id = ${userId}
  ), cand AS (
    SELECT c.user_id, count(DISTINCT v.series_id) FILTER (WHERE v.series_id IN (SELECT series_id FROM mine))::int AS common,
           count(*)::int AS owned,
           (array_agg(DISTINCT s.title) FILTER (WHERE v.series_id IN (SELECT series_id FROM mine)))[1:3] AS sample
    FROM collection_items c JOIN volumes v ON v.id = c.volume_id JOIN series s ON s.id = v.series_id
    JOIN users u ON u.id = c.user_id
    WHERE c.user_id <> ${userId} AND u.shelf_public AND u.handle IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM shelf_follows sf WHERE sf.follower_id = ${userId} AND sf.followed_user_id = c.user_id)
    GROUP BY c.user_id
  )
  SELECT u.handle, cand.common, cand.owned, coalesce(cand.sample, '{}') AS sample,
         (SELECT count(*)::int FROM shelf_follows WHERE followed_user_id = u.id) AS followers
  FROM cand JOIN users u ON u.id = cand.user_id
  WHERE cand.common > 0 OR NOT EXISTS (SELECT 1 FROM mine)
  ORDER BY cand.common DESC, cand.owned DESC LIMIT ${limit}`);

export { FOUNDING_UNTIL, communityStats } from "./community-stats";

/** Spoiler seçimi için serinin en yüksek cilt numarası. */
export async function seriesMaxVolume(seriesId: number): Promise<number> {
  const [r] = await rows<{ n: number | null }>(sql`SELECT max(number)::int AS n FROM volumes WHERE series_id = ${seriesId}`);
  return r?.n ?? 0;
}
