import { sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import * as s from "@/db/schema";

/** SMTP_URL ve MAIL_FROM tanımlı değilse e-postalar kuyrukta bekler. */
export const mailReady = () => Boolean(process.env.SMTP_URL && process.env.MAIL_FROM);

export async function queueMail(to: string, subject: string, body: string) {
  await (await getDb()).insert(s.mailOutbox).values({ recipient: to, subject: subject.replace(/[\r\n]+/g, " "), body });
}

let busy = false;
/** Kuyruktaki e-postaları gönderir. Aynı iletiyi iki süreç birden almasın diye satır önce ayrılır. */
export async function flushMail(limit = 50): Promise<number> {
  if (busy || !mailReady()) return 0;
  busy = true;
  let sent = 0;
  try {
    const { default: nodemailer } = await import("nodemailer");
    const tr = nodemailer.createTransport(process.env.SMTP_URL!);
    // Bekletilen sıfırlama ve doğrulama bağlantıları süresi dolduktan sonra gönderilmez.
    await (await getDb()).execute(sql`UPDATE mail_outbox SET status = 'failed', error = 'süresi doldu', body = '' WHERE status = 'pending' AND created_at < now() - interval '2 days'`);
    while (sent < limit) {
      const [m] = await rows<{ id: number; recipient: string; subject: string; body: string }>(sql`
        UPDATE mail_outbox SET attempts = attempts + 1, next_try_at = now() + interval '15 minutes'
        WHERE id = (SELECT id FROM mail_outbox WHERE status = 'pending' AND next_try_at <= now() ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
        RETURNING id, recipient, subject, body`);
      if (!m) break;
      try {
        await tr.sendMail({ from: process.env.MAIL_FROM, to: m.recipient, subject: m.subject, text: m.body });
        // Gönderilen iletinin metni (bağlantılar) saklanmaz.
        await (await getDb()).execute(sql`UPDATE mail_outbox SET status = 'sent', sent_at = now(), body = '', error = NULL WHERE id = ${m.id}`);
        sent++;
      } catch (e) {
        await (await getDb()).execute(sql`UPDATE mail_outbox SET error = ${String(e).slice(0, 300)}, status = CASE WHEN attempts >= 5 THEN 'failed' ELSE 'pending' END, body = CASE WHEN attempts >= 5 THEN '' ELSE body END WHERE id = ${m.id}`);
        if (/ECONN|EAUTH|ETIMEDOUT|ENOTFOUND/.test(String(e))) break;
      }
    }
    tr.close();
  } finally { busy = false; }
  return sent;
}
