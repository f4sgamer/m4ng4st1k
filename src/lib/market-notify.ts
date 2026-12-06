import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { SITE_URL } from "./config";
import { flushMail, queueMail } from "./mail";

type Mail = { subject: string; body: string };

/**
 * İkinci el pazarı bildirimi: her zaman site içi bildirim yazar; e-posta adresi doğrulanmışsa e-posta da kuyruğa alır.
 * Hata fırlatmaz (bildirim, asıl işlemi bozmamalı).
 */
export async function notifyUser(userId: string, text: string, href: string | null, mail?: Mail | false) {
  try {
    const [u] = await rows<{ email: string; verified: boolean }>(sql`
      WITH ins AS (
        INSERT INTO market_notifications (user_id, text, href) VALUES (${userId}, ${text.slice(0, 300)}, ${href}) RETURNING user_id
      )
      SELECT u.email, u.email_verified_at IS NOT NULL AS verified FROM users u JOIN ins ON ins.user_id = u.id`);
    if (mail !== false && u?.verified) {
      const m = mail ?? { subject: text.slice(0, 120), body: text };
      const link = href ? `\n\n${SITE_URL}${href}` : "";
      await queueMail(u.email, m.subject, `${m.body}${link}\n\nBildirim tercihlerin ve tüm işlemlerin: ${SITE_URL}/ikinci-el/panel\n\nMangastik İkinci El`);
      void flushMail().catch(() => {});
    }
  } catch (e) {
    console.error("[Pazar bildirimi]", e instanceof Error ? e.message : e);
  }
}

export async function notifyMany(userIds: string[], text: string, href: string | null, mail?: Mail | false) {
  for (const id of [...new Set(userIds)]) await notifyUser(id, text, href, mail);
}

export async function unreadNotificationCount(userId: string): Promise<number> {
  const [r] = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM market_notifications WHERE user_id = ${userId} AND read_at IS NULL`);
  return r?.n ?? 0;
}

export async function listNotifications(userId: string, limit = 50) {
  return rows<{ id: number; text: string; href: string | null; read: boolean; createdAt: string }>(sql`
    SELECT id, text, href, read_at IS NOT NULL AS read, created_at::text AS "createdAt"
    FROM market_notifications WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT ${limit}`);
}

export async function markNotificationsRead(userId: string) {
  await rows(sql`UPDATE market_notifications SET read_at = now() WHERE user_id = ${userId} AND read_at IS NULL RETURNING id`);
}
