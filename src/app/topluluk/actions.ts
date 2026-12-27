"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { allow, currentUser, requireAdmin } from "@/lib/auth";
import {
  addReviewReply, createThread, fileReport, isReportTarget, moderateContent, notifyOwners, postingProblem, rateProblem, setHelpful, setThreadFlags,
} from "@/lib/community";
import { ensureBotPersonas, runCommunityBotCycle, updateBotSettings } from "@/lib/community-bots";
import {
  AXES, LIMITS, MODERATION_MESSAGE, cleanRating, cleanSpoiler, cleanText, isReportReason, moderate, type Ratings,
} from "@/lib/community-shared";
import { markAllRead, notifyMany } from "@/lib/notify";

export type ActionState = { error?: string; ok?: string; href?: string };

const str = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v : "";
};
const id = (f: FormData, k: string) => {
  const n = Number(str(f, k));
  return Number.isInteger(n) && n > 0 && n < 2_147_483_647 ? n : null;
};

/** Ortak ön kontroller: oturum, kullanıcı adı, doğrulama, hız sınırı. */
async function writer() {
  const user = await currentUser();
  const problem = postingProblem(user);
  if (problem || !user?.handle) return { error: problem ?? "Yazmak için giriş yapmalısın." } as const;
  const rate = await rateProblem(user.id);
  if (rate) return { error: rate } as const;
  return { user: { ...user, handle: user.handle } } as const;
}

/* ---------- Cilt değerlendirmesi ---------- */

export async function saveReview(_: ActionState, f: FormData): Promise<ActionState> {
  const volumeId = id(f, "volumeId");
  if (!volumeId) return { error: "Cilt bulunamadı." };
  const w = await writer();
  if ("error" in w) return { error: w.error };
  const ratings = Object.fromEntries(AXES.map((a) => [a.key, cleanRating(f.get(a.key))])) as Ratings;
  const body = cleanText(f.get("body"), LIMITS.review) || null;
  if (!body && AXES.every((a) => ratings[a.key] === null)) return { error: "En az bir puan ver ya da birkaç cümle yaz." };
  if (body) {
    const issue = moderate(body);
    if (issue) return { error: MODERATION_MESSAGE[issue] };
  }
  const [v] = await rows<{ slug: string; number: number }>(sql`SELECT slug, number FROM volumes WHERE id = ${volumeId}`);
  if (!v) return { error: "Cilt bulunamadı." };
  const spoilerUpTo = body && f.get("spoiler") === "1" ? Math.max(v.number, 0) : null;
  await rows(sql`
    INSERT INTO volume_reviews (user_id, volume_id, r_translation, r_print, r_cover, r_value, body, spoiler_up_to)
    VALUES (${w.user.id}, ${volumeId}, ${ratings.rTranslation}, ${ratings.rPrint}, ${ratings.rCover}, ${ratings.rValue}, ${body}, ${spoilerUpTo})
    ON CONFLICT (user_id, volume_id) DO UPDATE SET
      r_translation = EXCLUDED.r_translation, r_print = EXCLUDED.r_print, r_cover = EXCLUDED.r_cover, r_value = EXCLUDED.r_value,
      body = EXCLUDED.body, spoiler_up_to = EXCLUDED.spoiler_up_to, updated_at = now()
    RETURNING id`);
  revalidatePath(`/manga/${v.slug}`);
  return { ok: "Değerlendirmen yayında. Teşekkürler!" };
}

export async function deleteReview(volumeId: number): Promise<ActionState> {
  const user = await currentUser();
  if (!user) return { error: "Giriş gerekli." };
  const [v] = await rows<{ slug: string }>(sql`
    DELETE FROM volume_reviews r USING volumes v WHERE r.volume_id = v.id AND r.user_id = ${user.id} AND r.volume_id = ${volumeId} RETURNING v.slug`);
  if (v) revalidatePath(`/manga/${v.slug}`);
  return { ok: "Değerlendirmen silindi." };
}

export async function toggleHelpful(reviewId: number, on: boolean): Promise<{ count: number; voted: boolean } | { error: string }> {
  const user = await currentUser();
  if (!user) return { error: "Oy vermek için giriş yapmalısın." };
  if (!Number.isInteger(reviewId) || reviewId <= 0) return { error: "Geçersiz istek." };
  const r = await setHelpful(user.id, reviewId, on);
  return r ?? { error: "Kendi incelemene oy veremezsin." };
}

/* ---------- İncelemeye cevap ---------- */

export async function addComment(_: ActionState, f: FormData): Promise<ActionState> {
  const targetId = id(f, "targetId");
  if (!targetId) return { error: "Geçersiz istek." };
  const w = await writer();
  if ("error" in w) return { error: w.error };
  const body = cleanText(f.get("body"), LIMITS.post);
  const issue = moderate(body);
  if (issue) return { error: MODERATION_MESSAGE[issue] };
  const href = await addReviewReply(w.user, targetId, body, cleanSpoiler(f.get("spoiler")));
  if (!href) return { error: "İnceleme bulunamadı." };
  revalidatePath(href.split("#")[0]);
  return { ok: "Cevabın yayında.", href };
}

/* ---------- Başlık açma ---------- */

export async function openThread(_: ActionState, f: FormData): Promise<ActionState> {
  const seriesId = id(f, "seriesId");
  const volumeId = id(f, "volumeId");
  const kind = str(f, "kind") === "question" ? "question" : "discussion";
  // Serisiz açılan sohbet, oda listesinde genel konu olarak görünür.
  const free = kind === "discussion" && str(f, "genel") === "1" && !seriesId;
  if (!seriesId && !free) return { error: "Seri bulunamadı." };
  if (kind === "question" && !volumeId) return { error: "Cilt bulunamadı." };
  const w = await writer();
  if ("error" in w) return { error: w.error };
  const title = cleanText(f.get("title"), LIMITS.threadTitle).replace(/\s+/g, " ");
  const body = cleanText(f.get("body"), LIMITS.threadBody) || null;
  if (title.length < 6) return { error: kind === "question" ? "Sorunu biraz daha açık yaz (en az 6 karakter)." : "Başlık en az 6 karakter olmalı." };
  const issue = moderate(`${title}\n${body ?? ""}`);
  if (issue) return { error: MODERATION_MESSAGE[issue] };
  if (kind === "question" && !allow(`soru:${w.user.id}`, 3, 1440)) {
    return { error: "Günde en fazla 3 soru sorabilirsin; sahiplerini bunaltmayalım." };
  }
  if (free && !allow(`oda:${w.user.id}`, 3, 1440)) return { error: "Günde en fazla 3 yeni sohbet açabilirsin." };
  const [ok] = free ? [{ slug: null }] : await rows<{ slug: string }>(sql`
    SELECT s.slug FROM series s WHERE s.id = ${seriesId}
      AND (${volumeId}::int IS NULL OR EXISTS (SELECT 1 FROM volumes v WHERE v.id = ${volumeId} AND v.series_id = s.id))`);
  if (!ok) return { error: "Seri bulunamadı." };
  const threadId = await createThread({
    userId: w.user.id, seriesId, volumeId: kind === "question" ? volumeId : null, kind, title, body, spoilerUpTo: cleanSpoiler(f.get("spoiler")),
  });
  if (kind === "question" && volumeId) await notifyOwners(w.user, volumeId, threadId, title);
  if (ok.slug) revalidatePath(`/seri/${ok.slug}/tartisma`);
  redirect(`/tartisma/${threadId}`);
}

/* ---------- Şikâyet ---------- */

export async function reportContent(_: ActionState, f: FormData): Promise<ActionState> {
  const user = await currentUser();
  if (!user) return { error: "Şikâyet için giriş yapmalısın." };
  const kind = str(f, "kind");
  const targetId = id(f, "targetId");
  const reason = str(f, "reason");
  if (!isReportTarget(kind) || !targetId || !isReportReason(reason)) return { error: "Bir neden seç." };
  if (!allow(`sikayet:${user.id}`, 20, 60)) return { error: "Çok fazla şikâyet gönderdin; biraz sonra tekrar dene." };
  const details = cleanText(f.get("details"), LIMITS.reportDetails) || null;
  const ok = await fileReport(user.id, kind, targetId, reason, details);
  if (!ok) return { error: "İçerik bulunamadı." };
  // Yöneticilere haber ver (en fazla saatte bir, okunmamış bildirim varsa yığılmaz).
  const admins = await rows<{ id: string }>(sql`SELECT id FROM users WHERE role = 'admin'`);
  await notifyMany(admins.map((a) => a.id), "moderation", "Yeni bir topluluk şikâyeti var", "/yonetim/topluluk");
  return { ok: "Teşekkürler, şikâyetin yönetime iletildi. En kısa sürede incelenecek." };
}

/* ---------- Bildirimler ---------- */

export async function readAllNotifications() {
  const user = await currentUser();
  if (!user) return;
  await markAllRead(user.id);
  revalidatePath("/", "layout");
}

/* ---------- Yönetim ---------- */

export async function moderateAction(f: FormData) {
  const admin = await requireAdmin();
  const kind = str(f, "kind");
  const targetId = id(f, "targetId");
  const action = str(f, "action");
  if (!isReportTarget(kind) || !targetId || !["remove", "dismiss", "restore"].includes(action)) return;
  await moderateContent(admin.id, kind, targetId, action as "remove" | "dismiss" | "restore");
  revalidatePath("/yonetim/topluluk");
}

export async function threadFlagsAction(f: FormData) {
  await requireAdmin();
  const threadId = id(f, "threadId");
  const flag = str(f, "flag");
  const on = str(f, "on") === "1";
  if (!threadId || !["pinned", "locked", "hidden"].includes(flag)) return;
  await setThreadFlags(threadId, { [flag]: on });
  revalidatePath(`/tartisma/${threadId}`);
  revalidatePath("/yonetim/topluluk");
}

export async function startClub(_: ActionState, f: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const slug = str(f, "slug").trim().toLowerCase();
  const [s] = await rows<{ id: number; title: string }>(sql`SELECT id, title FROM series WHERE slug = ${slug}`);
  if (!s) return { error: "Bu kısa adla seri bulunamadı (ör. berserk)." };
  const month = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "Europe/Istanbul" }).format(new Date());
  const title = cleanText(f.get("title"), LIMITS.threadTitle) || `Ayın Serisi (${month}): ${s.title}`;
  const body = cleanText(f.get("body"), LIMITS.threadBody) ||
    `Bu ay hep birlikte ${s.title} okuyoruz! Okumaya başlarken beklentilerini, ortasında izlenimlerini, bitirince de genel yorumunu buraya yaz. ` +
    `Hangi cilde kadar okuduğunu belirtip spoiler seçeneğini kullanırsan, geride kalanlar keyifle takip edebilir.`;
  await rows(sql`UPDATE threads SET pinned = false WHERE kind = 'club' AND pinned RETURNING id`);
  const threadId = await createThread({ userId: admin.id, seriesId: s.id, kind: "club", title, body, spoilerUpTo: null, pinned: true });
  const fans = await rows<{ userId: string }>(sql`
    SELECT DISTINCT user_id AS "userId" FROM (
      SELECT user_id FROM favorites WHERE series_id = ${s.id}
      UNION SELECT c.user_id FROM collection_items c JOIN volumes v ON v.id = c.volume_id WHERE v.series_id = ${s.id}
    ) x LIMIT 3000`);
  await notifyMany(fans.map((x) => x.userId), "club", `Ayın Serisi başladı: ${s.title}. Birlikte okuyalım!`, `/tartisma/${threadId}`);
  revalidatePath("/topluluk");
  return { ok: "Ayın Serisi başlığı açıldı.", href: `/tartisma/${threadId}` };
}

export async function saveBotSettingsAction(f: FormData) {
  await requireAdmin();
  const enabled = str(f, "enabled") === "1";
  const dailyMessageCap = Number(str(f, "dailyMessageCap")) || 40;
  const dailyThreadCap = Number(str(f, "dailyThreadCap"));
  await ensureBotPersonas();
  await updateBotSettings({
    enabled,
    dailyMessageCap,
    dailyThreadCap: Number.isFinite(dailyThreadCap) ? dailyThreadCap : 2,
  });
  revalidatePath("/yonetim/topluluk");
}

export async function triggerBotCycleAction() {
  await requireAdmin();
  await runCommunityBotCycle({ force: true });
  revalidatePath("/yonetim/topluluk");
  revalidatePath("/topluluk");
  revalidatePath("/sohbet");
}
