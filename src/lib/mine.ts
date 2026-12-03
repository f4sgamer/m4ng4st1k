import { sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import { COVER } from "@/db/queries";
import * as s from "@/db/schema";
import { and, eq } from "drizzle-orm";

export type Mine = { owned: number[]; alerts: Record<number, number>; favorite: boolean };

/** Kullanıcının bir serideki durumu */
export async function mineFor(userId: string, seriesId: number): Promise<Mine> {
  const [owned, alerts, fav] = await Promise.all([
    rows<{ id: number }>(sql`SELECT c.volume_id AS id FROM collection_items c JOIN volumes v ON v.id = c.volume_id WHERE c.user_id = ${userId} AND v.series_id = ${seriesId}`),
    rows<{ id: number; t: number }>(sql`SELECT a.volume_id AS id, a.target_price AS t FROM price_alerts a JOIN volumes v ON v.id = a.volume_id WHERE a.user_id = ${userId} AND a.active AND v.series_id = ${seriesId}`),
    rows<{ x: number }>(sql`SELECT 1 AS x FROM favorites WHERE user_id = ${userId} AND series_id = ${seriesId}`),
  ]);
  return { owned: owned.map((o) => o.id), alerts: Object.fromEntries(alerts.map((a) => [a.id, a.t])), favorite: fav.length > 0 };
}

export type MineOp =
  | { op: "own"; volumeId: number; on: boolean }
  | { op: "favorite"; seriesId: number; on: boolean }
  | { op: "alert"; volumeId: number; target: number | null };

const id = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) < 2 ** 31;
export function parseOp(x: unknown): MineOp | null {
  const o = x as Record<string, unknown> | null;
  if (!o || typeof o !== "object") return null;
  if (o.op === "own" && id(o.volumeId) && typeof o.on === "boolean") return { op: "own", volumeId: o.volumeId, on: o.on };
  if (o.op === "favorite" && id(o.seriesId) && typeof o.on === "boolean") return { op: "favorite", seriesId: o.seriesId, on: o.on };
  if (o.op === "alert" && id(o.volumeId) && (o.target === null || (id(o.target) && (o.target as number) <= 10_000_000))) return { op: "alert", volumeId: o.volumeId, target: o.target as number | null };
  return null;
}

/** Hata varsa kullanıcıya gösterilecek metni döner. */
export async function applyOp(userId: string, o: MineOp): Promise<string | null> {
  const db = await getDb();
  if (o.op === "favorite") {
    const key = and(eq(s.favorites.userId, userId), eq(s.favorites.seriesId, o.seriesId));
    if (!o.on) { await db.delete(s.favorites).where(key); return null; }
    if (!(await rows(sql`SELECT 1 FROM series WHERE id = ${o.seriesId}`)).length) return "Seri bulunamadı.";
    await db.insert(s.favorites).values({ userId, seriesId: o.seriesId }).onConflictDoNothing();
    return null;
  }
  if (o.op === "alert" && o.target === null) {
    await db.delete(s.priceAlerts).where(and(eq(s.priceAlerts.userId, userId), eq(s.priceAlerts.volumeId, o.volumeId)));
    return null;
  }
  if (o.op === "own" && !o.on) {
    await db.delete(s.collectionItems).where(and(eq(s.collectionItems.userId, userId), eq(s.collectionItems.volumeId, o.volumeId)));
    return null;
  }
  if (!(await rows(sql`SELECT 1 FROM volumes WHERE id = ${o.volumeId}`)).length) return "Cilt bulunamadı.";
  if (o.op === "own") {
    await db.insert(s.collectionItems).values({ userId, volumeId: o.volumeId }).onConflictDoNothing();
    return null;
  }
  const [b] = await rows<{ price: number | null }>(sql`
    SELECT min(l.price) AS price FROM listings l JOIN stores st ON st.id = l.store_id AND st.active
    WHERE l.volume_id = ${o.volumeId} AND l.in_stock AND l.match_status IN ('auto','approved')`);
  if (b.price !== null && b.price <= o.target!) return "Fiyat zaten bu hedefin altında. Daha düşük bir hedef gir.";
  const [n] = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM price_alerts WHERE user_id = ${userId} AND active`);
  if (n.n >= 300) return "En fazla 300 alarm kurabilirsin.";
  await db.insert(s.priceAlerts).values({ userId, volumeId: o.volumeId, targetPrice: o.target! })
    .onConflictDoUpdate({ target: [s.priceAlerts.userId, s.priceAlerts.volumeId], set: { targetPrice: o.target!, active: true, lastNotifiedAt: null, hitPrice: null } });
  return null;
}

/** Kitaplığım: favori veya en az bir cildi olan seriler */
export type ShelfRow = {
  id: number; slug: string; title: string; completed: boolean; favorite: boolean; total: number; owned: number;
  missing: { slug: string; number: number; label: string | null; price: number | null; store: string | null; cover: string | null }[];
};
export const myShelf = (userId: string) => rows<ShelfRow>(sql`
  SELECT s.id, s.slug, s.title, s.status = 'completed' AS completed,
    EXISTS (SELECT 1 FROM favorites f WHERE f.series_id = s.id AND f.user_id = ${userId}) AS favorite,
    count(v.id)::int AS total, count(c.volume_id)::int AS owned,
    coalesce(json_agg(json_build_object('slug', v.slug, 'number', v.number, 'label', v.label, 'price', b.price, 'store', b.store,
      'cover', ${COVER}) ORDER BY v.number) FILTER (WHERE c.volume_id IS NULL), '[]'::json) AS missing
  FROM series s JOIN volumes v ON v.series_id = s.id
  LEFT JOIN collection_items c ON c.volume_id = v.id AND c.user_id = ${userId}
  LEFT JOIN LATERAL (
    SELECT l.price, st.name AS store FROM listings l JOIN stores st ON st.id = l.store_id AND st.active
    WHERE l.volume_id = v.id AND l.in_stock AND l.match_status IN ('auto','approved') ORDER BY l.price, l.id LIMIT 1
  ) b ON true
  WHERE s.id IN (SELECT f.series_id FROM favorites f WHERE f.user_id = ${userId}
    UNION SELECT v2.series_id FROM collection_items c2 JOIN volumes v2 ON v2.id = c2.volume_id WHERE c2.user_id = ${userId})
  GROUP BY s.id ORDER BY s.title`);

export type AlertRow = { volumeId: number; slug: string; title: string; number: number; label: string | null; target: number; active: boolean; hitPrice: number | null; hitAt: string | null; price: number | null };
export const myAlerts = (userId: string) => rows<AlertRow>(sql`
  SELECT v.id AS "volumeId", v.slug, s.title, v.number, v.label, a.target_price AS target, a.active, a.hit_price AS "hitPrice",
    to_char(a.last_notified_at AT TIME ZONE 'Europe/Istanbul', 'DD.MM.YYYY') AS "hitAt",
    (SELECT min(l.price) FROM listings l JOIN stores st ON st.id = l.store_id AND st.active WHERE l.volume_id = v.id AND l.in_stock AND l.match_status IN ('auto','approved')) AS price
  FROM price_alerts a JOIN volumes v ON v.id = a.volume_id JOIN series s ON s.id = v.series_id
  WHERE a.user_id = ${userId} ORDER BY a.active, a.last_notified_at DESC NULLS LAST, s.title, v.number`);
