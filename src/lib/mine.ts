import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import { COVER } from "@/db/queries";
import * as s from "@/db/schema";

export type AlertSpec = { kind: "price" | "stock"; target: number };
export type Mine = {
  owned: number[];
  read: number[];
  wishlist: number[];
  alerts: Record<number, AlertSpec>;
  favorite: boolean;
};

/** Kullanıcının bir serideki durumu */
export async function mineFor(userId: string, seriesId: number): Promise<Mine> {
  const [coll, wish, alerts, fav] = await Promise.all([
    rows<{ id: number; read: boolean }>(sql`SELECT c.volume_id AS id, c.read FROM collection_items c JOIN volumes v ON v.id = c.volume_id WHERE c.user_id = ${userId} AND v.series_id = ${seriesId}`),
    rows<{ id: number }>(sql`SELECT w.volume_id AS id FROM wishlist_items w JOIN volumes v ON v.id = w.volume_id WHERE w.user_id = ${userId} AND v.series_id = ${seriesId}`),
    rows<{ id: number; k: string; t: number }>(sql`SELECT a.volume_id AS id, a.kind AS k, a.target_price AS t FROM price_alerts a JOIN volumes v ON v.id = a.volume_id WHERE a.user_id = ${userId} AND a.active AND v.series_id = ${seriesId}`),
    rows<{ x: number }>(sql`SELECT 1 AS x FROM favorites WHERE user_id = ${userId} AND series_id = ${seriesId}`),
  ]);
  return {
    owned: coll.map((o) => o.id),
    read: coll.filter((o) => o.read).map((o) => o.id),
    wishlist: wish.map((w) => w.id),
    alerts: Object.fromEntries(alerts.map((a) => [a.id, { kind: a.k === "stock" ? "stock" : "price", target: a.t }])),
    favorite: fav.length > 0,
  };
}

export type MineOp =
  | { op: "own"; volumeId: number; on: boolean }
  | { op: "read"; volumeId: number; on: boolean }
  | { op: "wish"; volumeId: number; on: boolean }
  /** Raftaki cilt için ödenen tutar (kuruş); null siler. Yıl özetindeki harcama bunu kullanır. */
  | { op: "paid"; volumeId: number; price: number | null }
  | { op: "favorite"; seriesId: number; on: boolean }
  /** Bir serinin 1..upTo ciltlerini (upTo yoksa hepsini) tek seferde rafa ekler. */
  | { op: "ownSeries"; slug: string; upTo: number | null }
  /** Rafındaki ciltlerin okuma durumunu tek seferde ayarlar: 1..upTo okundu, sonrası okunmadı (null = hepsi okundu). */
  | { op: "readSeries"; seriesId: number; upTo: number | null }
  /** Rafta olmayan bütün ciltleri istek listesine ekler. */
  | { op: "wishMissing"; seriesId: number }
  /** Seriyi bütün ciltleriyle raftan kaldırır; not defterine dokunmaz. */
  | { op: "disownSeries"; seriesId: number }
  | { op: "rate"; seriesId: number; rating: number | null }
  | { op: "alert"; volumeId: number; target: number | null; kind?: "price" | "stock" };

const id = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) < 2 ** 31;
export function parseOp(x: unknown): MineOp | null {
  const o = x as Record<string, unknown> | null;
  if (!o || typeof o !== "object") return null;
  if (o.op === "own" && id(o.volumeId) && typeof o.on === "boolean") return { op: "own", volumeId: o.volumeId, on: o.on };
  if (o.op === "read" && id(o.volumeId) && typeof o.on === "boolean") return { op: "read", volumeId: o.volumeId, on: o.on };
  if (o.op === "wish" && id(o.volumeId) && typeof o.on === "boolean") return { op: "wish", volumeId: o.volumeId, on: o.on };
  if (o.op === "paid" && id(o.volumeId) && (o.price === null || (Number.isInteger(o.price) && (o.price as number) >= 0 && (o.price as number) <= 10_000_000))) {
    return { op: "paid", volumeId: o.volumeId, price: o.price as number | null };
  }
  if (o.op === "favorite" && id(o.seriesId) && typeof o.on === "boolean") return { op: "favorite", seriesId: o.seriesId, on: o.on };
  if (o.op === "ownSeries" && typeof o.slug === "string" && /^[a-z0-9-]{1,120}$/.test(o.slug)) {
    if (o.upTo === null || o.upTo === undefined) return { op: "ownSeries", slug: o.slug, upTo: null };
    if (Number.isInteger(o.upTo) && (o.upTo as number) >= 1 && (o.upTo as number) <= 2000) return { op: "ownSeries", slug: o.slug, upTo: o.upTo as number };
    return null;
  }
  if (o.op === "readSeries" && id(o.seriesId)) {
    if (o.upTo === null) return { op: "readSeries", seriesId: o.seriesId, upTo: null };
    // Numarasız (tek ciltlik) eserlerin numarası 0 olduğu için "hiçbiri" -1 ile gönderilir.
    return Number.isInteger(o.upTo) && (o.upTo as number) >= -1 && (o.upTo as number) <= 2000 ? { op: "readSeries", seriesId: o.seriesId, upTo: o.upTo as number } : null;
  }
  if (o.op === "wishMissing" && id(o.seriesId)) return { op: "wishMissing", seriesId: o.seriesId };
  if (o.op === "disownSeries" && id(o.seriesId)) return { op: "disownSeries", seriesId: o.seriesId };
  if (o.op === "rate" && id(o.seriesId) && (o.rating === null || (Number.isInteger(o.rating) && (o.rating as number) >= 1 && (o.rating as number) <= 5))) {
    return { op: "rate", seriesId: o.seriesId, rating: o.rating as number | null };
  }
  if (o.op === "alert" && id(o.volumeId)) {
    if (o.kind === "stock") return { op: "alert", volumeId: o.volumeId, target: 0, kind: "stock" };
    if (o.target === null || (id(o.target) && (o.target as number) <= 10_000_000)) {
      return { op: "alert", volumeId: o.volumeId, target: o.target as number | null };
    }
  }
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
  if (o.op === "ownSeries") {
    const vols = await rows<{ id: number }>(sql`
      SELECT v.id FROM volumes v JOIN series s ON s.id = v.series_id
      WHERE s.slug = ${o.slug} ${o.upTo === null ? sql`` : sql`AND v.number <= ${o.upTo}`}
      ORDER BY v.number LIMIT 2000`);
    if (!vols.length) return "Bu seride eklenecek cilt bulunamadı.";
    const ids = vols.map((v) => v.id);
    await db.insert(s.collectionItems).values(ids.map((volumeId) => ({ userId, volumeId }))).onConflictDoNothing();
    await db.delete(s.wishlistItems).where(and(eq(s.wishlistItems.userId, userId), inArray(s.wishlistItems.volumeId, ids)));
    return null;
  }
  if (o.op === "readSeries") {
    await db.execute(sql`
      UPDATE collection_items c SET read = ${o.upTo === null ? sql`true` : sql`(v.number <= ${o.upTo})`}
      FROM volumes v WHERE v.id = c.volume_id AND v.series_id = ${o.seriesId} AND c.user_id = ${userId}`);
    return null;
  }
  if (o.op === "wishMissing") {
    await db.execute(sql`
      INSERT INTO wishlist_items (user_id, volume_id)
      SELECT ${userId}::uuid, v.id FROM volumes v WHERE v.series_id = ${o.seriesId}
        AND NOT EXISTS (SELECT 1 FROM collection_items c WHERE c.user_id = ${userId} AND c.volume_id = v.id)
      ON CONFLICT DO NOTHING`);
    return null;
  }
  if (o.op === "disownSeries") {
    await db.execute(sql`DELETE FROM collection_items c USING volumes v WHERE v.id = c.volume_id AND v.series_id = ${o.seriesId} AND c.user_id = ${userId}`);
    return null;
  }
  if (o.op === "rate") {
    if (!(await rows(sql`SELECT 1 FROM series WHERE id = ${o.seriesId}`)).length) return "Seri bulunamadı.";
    await db.insert(s.bookNotes).values({ userId, seriesId: o.seriesId, rating: o.rating })
      .onConflictDoUpdate({ target: [s.bookNotes.userId, s.bookNotes.seriesId], set: { rating: o.rating } });
    return null;
  }
  if (o.op === "paid") {
    const done = await db.update(s.collectionItems).set({ paidPrice: o.price })
      .where(and(eq(s.collectionItems.userId, userId), eq(s.collectionItems.volumeId, o.volumeId))).returning({ id: s.collectionItems.volumeId });
    return done.length ? null : "Önce cildi rafına ekle.";
  }
  if (o.op === "alert" && o.target === null) {
    await db.delete(s.priceAlerts).where(and(eq(s.priceAlerts.userId, userId), eq(s.priceAlerts.volumeId, o.volumeId)));
    return null;
  }
  if (o.op === "own" && !o.on) {
    await db.delete(s.collectionItems).where(and(eq(s.collectionItems.userId, userId), eq(s.collectionItems.volumeId, o.volumeId)));
    return null;
  }
  if (o.op === "wish" && !o.on) {
    await db.delete(s.wishlistItems).where(and(eq(s.wishlistItems.userId, userId), eq(s.wishlistItems.volumeId, o.volumeId)));
    return null;
  }
  if (!(await rows(sql`SELECT 1 FROM volumes WHERE id = ${o.volumeId}`)).length) return "Cilt bulunamadı.";
  if (o.op === "own") {
    await db.insert(s.collectionItems).values({ userId, volumeId: o.volumeId }).onConflictDoNothing();
    await db.delete(s.wishlistItems).where(and(eq(s.wishlistItems.userId, userId), eq(s.wishlistItems.volumeId, o.volumeId)));
    return null;
  }
  if (o.op === "read") {
    if (o.on) {
      await db.insert(s.collectionItems).values({ userId, volumeId: o.volumeId, read: true })
        .onConflictDoUpdate({ target: [s.collectionItems.userId, s.collectionItems.volumeId], set: { read: true } });
      await db.delete(s.wishlistItems).where(and(eq(s.wishlistItems.userId, userId), eq(s.wishlistItems.volumeId, o.volumeId)));
    } else {
      await db.update(s.collectionItems).set({ read: false })
        .where(and(eq(s.collectionItems.userId, userId), eq(s.collectionItems.volumeId, o.volumeId)));
    }
    return null;
  }
  if (o.op === "wish") {
    await db.insert(s.wishlistItems).values({ userId, volumeId: o.volumeId }).onConflictDoNothing();
    return null;
  }
  const [b] = await rows<{ price: number | null }>(sql`
    SELECT min(l.price) AS price FROM listings l JOIN stores st ON st.id = l.store_id AND st.active
    WHERE l.volume_id = ${o.volumeId} AND l.in_stock AND l.match_status IN ('auto','approved')`);
  const [n] = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM price_alerts WHERE user_id = ${userId} AND active`);
  if (n.n >= 300) return "En fazla 300 alarm kurabilirsin.";
  if (o.kind === "stock") {
    if (b.price !== null) return "Bu cilt şu anda stokta. Fiyat alarmı kurabilirsin.";
    await db.insert(s.priceAlerts).values({ userId, volumeId: o.volumeId, kind: "stock", targetPrice: 0 })
      .onConflictDoUpdate({ target: [s.priceAlerts.userId, s.priceAlerts.volumeId], set: { kind: "stock", targetPrice: 0, active: true, lastNotifiedAt: null, hitPrice: null } });
    return null;
  }
  if (b.price !== null && b.price <= o.target!) return "Fiyat zaten bu hedefin altında. Daha düşük bir hedef gir.";
  await db.insert(s.priceAlerts).values({ userId, volumeId: o.volumeId, kind: "price", targetPrice: o.target! })
    .onConflictDoUpdate({ target: [s.priceAlerts.userId, s.priceAlerts.volumeId], set: { kind: "price", targetPrice: o.target!, active: true, lastNotifiedAt: null, hitPrice: null } });
  return null;
}

export type SeriesVolume = {
  id: number; slug: string; number: number; label: string | null; cover: string | null;
  owned: boolean; read: boolean; wish: boolean; price: number | null; store: string | null;
  /** Kullanıcının bu cilde ödediği tutar (kuruş) */
  paid: number | null;
};
/** Kitaplık panelindeki cilt ızgarası: serinin bütün ciltleri ve kullanıcının her birindeki durumu. */
export const mySeriesVolumes = (userId: string, seriesId: number) => rows<SeriesVolume>(sql`
  SELECT v.id, v.slug, v.number, v.label, ${COVER} AS cover,
    c.volume_id IS NOT NULL AS owned, coalesce(c.read, false) AS read, w.volume_id IS NOT NULL AS wish, b.price, b.store, c.paid_price AS paid
  FROM volumes v
  LEFT JOIN collection_items c ON c.volume_id = v.id AND c.user_id = ${userId}
  LEFT JOIN wishlist_items w ON w.volume_id = v.id AND w.user_id = ${userId}
  LEFT JOIN LATERAL (
    SELECT l.price, st.name AS store FROM listings l JOIN stores st ON st.id = l.store_id AND st.active
    WHERE l.volume_id = v.id AND l.in_stock AND l.match_status IN ('auto','approved') ORDER BY l.price, l.id LIMIT 1
  ) b ON true
  WHERE v.series_id = ${seriesId} ORDER BY v.number, v.id`);

export type NextRead = {
  seriesId: number; title: string; volumeId: number; slug: string; number: number; label: string | null; cover: string | null;
  readCount: number; owned: number;
};
/** Her seride sıradaki okunmamış cilt; yarım kalan seriler önce, bitmeye en yakın olan en başta. */
export const nextReads = (userId: string, limit = 12) => rows<NextRead>(sql`
  WITH own AS (
    SELECT v.id, v.series_id, v.slug, v.number, v.label, ${COVER} AS cover, c.read,
      count(*) OVER w AS owned, count(*) FILTER (WHERE c.read) OVER w AS read_count,
      row_number() OVER (PARTITION BY v.series_id, c.read ORDER BY v.number, v.id) AS rn
    FROM collection_items c JOIN volumes v ON v.id = c.volume_id
    WHERE c.user_id = ${userId} WINDOW w AS (PARTITION BY v.series_id)
  )
  SELECT s.id AS "seriesId", s.title, o.id AS "volumeId", o.slug, o.number, o.label, o.cover, o.read_count::int AS "readCount", o.owned::int AS owned
  FROM own o JOIN series s ON s.id = o.series_id
  WHERE NOT o.read AND o.rn = 1
  ORDER BY (o.read_count > 0) DESC, o.read_count::float8 / o.owned DESC, s.title LIMIT ${limit}`);

/** Kitaplığım: favori veya en az bir cildi olan seriler */
export type ShelfRow = {
  id: number; slug: string; title: string; completed: boolean; favorite: boolean; total: number; owned: number; readCount: number;
  missing: { id: number; slug: string; number: number; label: string | null; price: number | null; store: string | null; cover: string | null }[];
};
export const myShelf = (userId: string) => rows<ShelfRow>(sql`
  SELECT s.id, s.slug, s.title, s.status = 'completed' AS completed,
    EXISTS (SELECT 1 FROM favorites f WHERE f.series_id = s.id AND f.user_id = ${userId}) AS favorite,
    count(v.id)::int AS total, count(c.volume_id)::int AS owned,
    count(c.volume_id) FILTER (WHERE c.read)::int AS "readCount",
    coalesce(json_agg(json_build_object('id', v.id, 'slug', v.slug, 'number', v.number, 'label', v.label, 'price', b.price, 'store', b.store,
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

export type ShelfStats = {
  owned: number; read: number; wishlist: number; marketValue: number;
  publishers: { name: string; count: number }[];
  genres: { name: string; count: number }[];
};
export async function myShelfStats(userId: string): Promise<ShelfStats> {
  const [[base], pubs, gens] = await Promise.all([
    rows<{ owned: number; read: number; wishlist: number; marketValue: number }>(sql`
      SELECT (SELECT count(*)::int FROM collection_items WHERE user_id = ${userId}) AS owned,
             (SELECT count(*)::int FROM collection_items WHERE user_id = ${userId} AND read) AS read,
             (SELECT count(*)::int FROM wishlist_items WHERE user_id = ${userId}) AS wishlist,
             coalesce((SELECT sum(b.price)::int FROM collection_items c LEFT JOIN LATERAL (
               SELECT min(l.price) AS price FROM listings l JOIN stores st ON st.id = l.store_id AND st.active
               WHERE l.volume_id = c.volume_id AND l.in_stock AND l.match_status IN ('auto','approved')
             ) b ON true WHERE c.user_id = ${userId}), 0) AS "marketValue"`),
    rows<{ name: string; count: number }>(sql`
      SELECT p.name, count(*)::int AS count FROM collection_items c
      JOIN volumes v ON v.id = c.volume_id JOIN series s ON s.id = v.series_id JOIN publishers p ON p.id = s.publisher_id
      WHERE c.user_id = ${userId} GROUP BY p.name ORDER BY count DESC LIMIT 6`),
    rows<{ name: string; count: number }>(sql`
      SELECT g.name, count(DISTINCT c.volume_id)::int AS count FROM collection_items c
      JOIN volumes v ON v.id = c.volume_id JOIN series_genres sg ON sg.series_id = v.series_id JOIN genres g ON g.id = sg.genre_id
      WHERE c.user_id = ${userId} GROUP BY g.name ORDER BY count DESC LIMIT 6`),
  ]);
  return { ...(base ?? { owned: 0, read: 0, wishlist: 0, marketValue: 0 }), publishers: pubs, genres: gens };
}

export type WishlistRow = {
  volumeId: number; slug: string; title: string; number: number; label: string | null; cover: string | null;
  price: number | null; listPrice: number | null; store: string | null; isAllTimeLow: boolean;
};
export const myWishlist = (userId: string) => rows<WishlistRow>(sql`
  SELECT v.id AS "volumeId", v.slug, s.title, v.number, v.label, ${COVER} AS cover, b.price, b.list_price AS "listPrice", b.store,
         (b.price IS NOT NULL AND hl."allTimeLow" IS NOT NULL AND hl."refAll" > b.price AND b.price <= hl."allTimeLow") AS "isAllTimeLow"
  FROM wishlist_items w JOIN volumes v ON v.id = w.volume_id JOIN series s ON s.id = v.series_id
  LEFT JOIN LATERAL (
    SELECT l.price, l.list_price, st.name AS store FROM listings l JOIN stores st ON st.id = l.store_id AND st.active
    WHERE l.volume_id = v.id AND l.in_stock AND l.match_status IN ('auto','approved') ORDER BY l.price, l.id LIMIT 1
  ) b ON true
  LEFT JOIN LATERAL (
    SELECT min(x.low) AS "allTimeLow", min(x.top) AS "refAll" FROM (
      SELECT min(ph.price) FILTER (WHERE ph.in_stock) AS low, max(ph.price) FILTER (WHERE ph.in_stock) AS top
      FROM listings l JOIN stores st ON st.id = l.store_id AND st.active JOIN price_history ph ON ph.listing_id = l.id
      WHERE l.volume_id = v.id AND l.match_status IN ('auto','approved') GROUP BY l.id
    ) x
  ) hl ON true
  WHERE w.user_id = ${userId} ORDER BY s.title, v.number`);

export type AlertRow = {
  volumeId: number; slug: string; title: string; number: number; label: string | null;
  kind: "price" | "stock"; target: number; active: boolean; hitPrice: number | null; hitAt: string | null; price: number | null;
};
export const myAlerts = (userId: string) => rows<AlertRow>(sql`
  SELECT v.id AS "volumeId", v.slug, s.title, v.number, v.label,
    CASE WHEN a.kind = 'stock' THEN 'stock' ELSE 'price' END AS kind,
    a.target_price AS target, a.active, a.hit_price AS "hitPrice",
    to_char(a.last_notified_at AT TIME ZONE 'Europe/Istanbul', 'DD.MM.YYYY') AS "hitAt",
    (SELECT min(l.price) FROM listings l JOIN stores st ON st.id = l.store_id AND st.active WHERE l.volume_id = v.id AND l.in_stock AND l.match_status IN ('auto','approved')) AS price
  FROM price_alerts a JOIN volumes v ON v.id = a.volume_id JOIN series s ON s.id = v.series_id
  WHERE a.user_id = ${userId} ORDER BY a.active, a.last_notified_at DESC NULLS LAST, s.title, v.number`);

export type ExportItem = {
  series: string; volume: number; label: string | null; publisher: string; isbn: string | null;
  status: "owned" | "wishlist"; read: boolean; currentPrice: number | null; store: string | null;
};
export const exportMyCollection = (userId: string) => rows<ExportItem>(sql`
  SELECT s.title AS series, v.number AS volume, v.label, p.name AS publisher, v.isbn,
         'owned' AS status, c.read, b.price AS "currentPrice", b.store
  FROM collection_items c JOIN volumes v ON v.id = c.volume_id JOIN series s ON s.id = v.series_id JOIN publishers p ON p.id = s.publisher_id
  LEFT JOIN LATERAL (SELECT l.price, st.name AS store FROM listings l JOIN stores st ON st.id = l.store_id AND st.active WHERE l.volume_id = v.id AND l.in_stock AND l.match_status IN ('auto','approved') ORDER BY l.price, l.id LIMIT 1) b ON true
  WHERE c.user_id = ${userId}
  UNION ALL
  SELECT s.title AS series, v.number AS volume, v.label, p.name AS publisher, v.isbn,
         'wishlist' AS status, false AS read, b.price AS "currentPrice", b.store
  FROM wishlist_items w JOIN volumes v ON v.id = w.volume_id JOIN series s ON s.id = v.series_id JOIN publishers p ON p.id = s.publisher_id
  LEFT JOIN LATERAL (SELECT l.price, st.name AS store FROM listings l JOIN stores st ON st.id = l.store_id AND st.active WHERE l.volume_id = v.id AND l.in_stock AND l.match_status IN ('auto','approved') ORDER BY l.price, l.id LIMIT 1) b ON true
  WHERE w.user_id = ${userId}
  ORDER BY status, series, volume`);
