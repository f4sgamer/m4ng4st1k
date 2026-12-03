import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { SITE_URL } from "./config";
import { flushMail, queueMail } from "./mail";
import { formatPrice, volumeName } from "./text";

type Hit = {
  email: string; verified: boolean; kind: string; price: number; target: number;
  title: string; number: number; label: string | null; slug: string; store: string;
};

/** Hedefe inen fiyat alarmlarını ve stoka giren cilt alarmlarını çalıştırır. */
export async function checkAlerts(volumeId?: number): Promise<number> {
  const hits = await rows<Hit>(sql`
    WITH best AS (
      SELECT a.id, b.price, b.store FROM price_alerts a
      JOIN LATERAL (
        SELECT l.price, st.name AS store FROM listings l JOIN stores st ON st.id = l.store_id AND st.active
        JOIN volumes v ON v.id = l.volume_id JOIN series se ON se.id = v.series_id JOIN publishers p ON p.id = se.publisher_id AND p.allowed
        WHERE l.volume_id = a.volume_id AND l.in_stock AND l.match_status IN ('auto','approved') ORDER BY l.price, l.id LIMIT 1
      ) b ON (a.kind = 'stock' OR b.price <= a.target_price)
      WHERE a.active ${volumeId === undefined ? sql`` : sql`AND a.volume_id = ${volumeId}`}
    ), done AS (
      UPDATE price_alerts a SET active = false, last_notified_at = now(), hit_price = best.price FROM best
      WHERE a.id = best.id AND a.active RETURNING a.user_id, a.volume_id, a.kind, a.target_price, best.price, best.store
    )
    SELECT u.email, u.email_verified_at IS NOT NULL AS verified, d.kind, d.price, d.target_price AS target, d.store, s.title, v.number, v.label, v.slug
    FROM done d JOIN users u ON u.id = d.user_id JOIN volumes v ON v.id = d.volume_id JOIN series s ON s.id = v.series_id`);
  const by = new Map<string, Hit[]>();
  for (const h of hits) if (h.verified) by.set(h.email, [...(by.get(h.email) ?? []), h]);
  for (const [email, list] of by) {
    const name = (h: Hit) => volumeName(h.title, h.number, h.label);
    const subject = list.length === 1
      ? (list[0].kind === "stock" ? `${name(list[0])} yeniden stokta (${formatPrice(list[0].price)})` : `${name(list[0])} ${formatPrice(list[0].price)} oldu`)
      : `${list.length} ciltte alarmın gerçekleşti`;
    const body = list.map((h) => h.kind === "stock"
      ? `${name(h)}\nStoka geri döndü: ${formatPrice(h.price)} (${h.store})\n${SITE_URL}/manga/${h.slug}`
      : `${name(h)}\n${formatPrice(h.price)} (${h.store}), hedefin ${formatPrice(h.target)}\n${SITE_URL}/manga/${h.slug}`).join("\n\n");
    await queueMail(email, subject, `${body}\n\nFiyat ve stok mağazada değişebilir. Alarm bir kez çalışır; yeniden kurmak için: ${SITE_URL}/kitapligim/alarmlar\n\nMangastik`);
  }
  if (by.size) await flushMail();
  return hits.length;
}
