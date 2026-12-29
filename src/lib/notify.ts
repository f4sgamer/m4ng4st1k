import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { allow } from "./auth";
import { SITE_URL } from "./config";
import { flushMail, mailReady, queueMail } from "./mail";

/**
 * Site geneli (topluluk) bildirimleri.
 * kind: follow | shelf_like | mention | quote | reply_thread | reply_review | reply_news | helpful | question | release | club | moderation
 */
export type NotifyKind = "follow" | "shelf_like" | "mention" | "quote" | "reply_thread" | "reply_review" | "reply_news" | "helpful" | "question" | "release" | "club" | "moderation";

/** E-posta da gönderilen bildirim türleri (kişiye doğrudan yazılanlar). */
const MAIL_KINDS: NotifyKind[] = ["question", "mention", "quote", "reply_thread", "reply_review"];

type Opts = { actorId?: string | null; mailSubject?: string };

/**
 * Bildirim yazar. Aynı kişiye aynı bağlantı için okunmamış bir bildirim zaten varsa yenisi eklenmez (yığılma olmasın).
 * Kişiye doğrudan yazılan bildirimlerde, e-posta doğrulanmışsa ve 6 saatte 4'ü geçmediyse e-posta da gider.
 * Hata fırlatmaz: bildirim, asıl işlemi bozmamalı.
 */
export async function notify(userId: string, kind: NotifyKind, text: string, href: string | null, opts: Opts = {}) {
  if (opts.actorId && opts.actorId === userId) return;
  try {
    const [u] = await rows<{ email: string; verified: boolean }>(sql`
      WITH ins AS (
        INSERT INTO notifications (user_id, actor_id, kind, text, href)
        SELECT ${userId}, ${opts.actorId ?? null}, ${kind}, ${text.slice(0, 300)}, ${href}
        WHERE NOT EXISTS (
          SELECT 1 FROM notifications WHERE user_id = ${userId} AND kind = ${kind} AND href IS NOT DISTINCT FROM ${href} AND read_at IS NULL
        )
        RETURNING user_id
      )
      SELECT u.email, u.email_verified_at IS NOT NULL AS verified FROM users u JOIN ins ON ins.user_id = u.id`);
    if (u?.verified && !u.email.endsWith(".invalid") && MAIL_KINDS.includes(kind) && mailReady() && allow(`bildirim-eposta:${userId}`, 4, 360)) {
      const link = href ? `\n\n${SITE_URL}${href}` : "";
      await queueMail(u.email, opts.mailSubject ?? text.slice(0, 120), `Merhaba,\n\n${text}${link}\n\nTüm bildirimlerin: ${SITE_URL}/bildirimler\n\nMangastik`);
      void flushMail().catch(() => {});
    }
  } catch (e) {
    console.error("[Bildirim]", e instanceof Error ? e.message : e);
  }
}

export async function notifyMany(userIds: string[], kind: NotifyKind, text: string, href: string | null, opts: Opts = {}) {
  for (const id of new Set(userIds)) await notify(id, kind, text, href, opts);
}

export async function unreadCount(userId: string): Promise<number> {
  const [r] = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM notifications WHERE user_id = ${userId} AND read_at IS NULL`);
  return r?.n ?? 0;
}

export type NotificationRow = { id: number; kind: string; text: string; href: string | null; read: boolean; createdAt: string; actorHandle: string | null };
export const listNotifications = (userId: string, limit = 80) => rows<NotificationRow>(sql`
  SELECT n.id, n.kind, n.text, n.href, n.read_at IS NOT NULL AS read, n.created_at::text AS "createdAt",
         CASE WHEN a.shelf_public THEN a.handle END AS "actorHandle"
  FROM notifications n LEFT JOIN users a ON a.id = n.actor_id
  WHERE n.user_id = ${userId} ORDER BY n.created_at DESC LIMIT ${limit}`);

export async function markAllRead(userId: string) {
  await rows(sql`UPDATE notifications SET read_at = now() WHERE user_id = ${userId} AND read_at IS NULL RETURNING id`);
}
