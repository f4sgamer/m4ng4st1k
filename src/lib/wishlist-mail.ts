import { sql } from "drizzle-orm";
import { getDb, rowsOn } from "@/db/client";
import { wishlistPrices } from "@/db/queries";
import { SITE_URL } from "./config";
import { formatPrice, volumeName } from "./text";

/** Bir cildin yeniden bildirilmesi için gereken en küçük düşüş ve gerçek indirim yüzdesi. */
const MIN_PCT = 5;
const MAX_LINES = 20;

type Item = { userId: string; volumeId: number; seen: number | null; email: string; wants: boolean; resting: boolean };

/**
 * İstek listesindeki ciltlerde gerçek indirim olunca okur başına tek e-posta hazırlar (/hesap'taki seçenek).
 * Fiyat, en son bildirilen veya sonradan görülen en yüksek fiyatın en az %5 altına inmelidir. İlk görülen fiyat
 * yalnızca kaydedilir; böylece zaten indirimde olan ciltler için toplu e-posta gitmez.
 * Okura en çok günde bir, aynı cilt için haftada bir e-posta gider.
 */
export async function queueWishlistDrops(): Promise<number> {
  const prices = new Map((await wishlistPrices()).map((v) => [v.id, v]));
  if (!prices.size) return 0;
  return (await getDb()).transaction(async (tx) => {
    const items = await rowsOn<Item>(tx, sql`
      SELECT w.user_id AS "userId", w.volume_id AS "volumeId", w.seen_price AS seen, u.email,
        (u.wishlist_digest AND u.email_verified_at IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM collection_items c WHERE c.user_id = w.user_id AND c.volume_id = w.volume_id)) AS wants,
        (coalesce(w.notified_at > now() - interval '7 days', false)
          OR EXISTS (SELECT 1 FROM wishlist_items x WHERE x.user_id = w.user_id AND x.notified_at > now() - interval '20 hours')) AS resting
      FROM wishlist_items w JOIN users u ON u.id = w.user_id
      ORDER BY w.user_id, w.volume_id FOR UPDATE OF w`);
    const updates: { u: string; v: number; p: number; n: boolean }[] = [];
    const mails = new Map<string, { price: number; pct: number; text: string; name: string }[]>();
    for (const it of items) {
      const v = prices.get(it.volumeId);
      if (!v?.price) continue;
      const dropped = it.seen !== null && v.price <= it.seen * (1 - MIN_PCT / 100) && v.realDropPct >= MIN_PCT;
      if (it.wants && dropped) {
        // Bekleme süresindeyse kıyas fiyatı korunur; indirim sürüyorsa sonraki taramada bildirilir.
        if (it.resting) continue;
        const name = volumeName(v.seriesTitle, v.number, v.label);
        mails.set(it.email, [...(mails.get(it.email) ?? []), {
          price: v.price, pct: v.realDropPct, name,
          text: `${name}\n${formatPrice(v.price)}${v.store ? ` (${v.store})` : ""}, son 90 güne göre %${v.realDropPct} indirim\n${SITE_URL}/manga/${v.slug}`,
        }]);
        updates.push({ u: it.userId, v: it.volumeId, p: v.price, n: true });
      } else if (it.seen === null || v.price > it.seen || (!it.wants && v.price !== it.seen)) {
        updates.push({ u: it.userId, v: it.volumeId, p: v.price, n: false });
      }
    }
    if (updates.length) {
      await tx.execute(sql`
        UPDATE wishlist_items w SET seen_price = x.p, notified_at = CASE WHEN x.n THEN now() ELSE w.notified_at END
        FROM json_to_recordset(${JSON.stringify(updates)}::json) AS x(u uuid, v int, p int, n boolean)
        WHERE w.user_id = x.u AND w.volume_id = x.v`);
    }
    for (const [email, all] of mails) {
      const list = all.sort((a, b) => b.pct - a.pct);
      const subject = list.length === 1 ? `İstek listende indirim: ${list[0].name} ${formatPrice(list[0].price)}` : `İstek listendeki ${list.length} ciltte indirim var`;
      const more = list.length > MAX_LINES ? `\n\nve ${list.length - MAX_LINES} cilt daha` : "";
      const body = `${list.slice(0, MAX_LINES).map((l) => l.text).join("\n\n")}${more}\n\nFiyat ve stok mağazada değişebilir. Bu e-postaları almak istemiyorsan ${SITE_URL}/hesap sayfasındaki istek listesi seçeneğini kapat.\n\nMangastik`;
      await rowsOn(tx, sql`INSERT INTO mail_outbox (recipient, subject, body) VALUES (${email}, ${subject.replace(/[\r\n]+/g, " ")}, ${body}) RETURNING id`);
    }
    return mails.size;
  });
}
