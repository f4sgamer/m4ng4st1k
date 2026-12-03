import { cache } from "react";
import { sql, type SQL } from "drizzle-orm";
import { rows } from "./client";
import { compareOffers, discountPct, shippingFor } from "@/lib/pricing";
import type { Filters, SortKey } from "@/lib/filters";
import { searchTokens } from "@/lib/text";

export type VolumeCard = {
  id: number; slug: string; number: number; label: string | null; seriesTitle: string; seriesSlug: string;
  publisher: string; author: string | null; isbn: string | null; coverUrl: string | null; releaseDate: string | null;
  price: number | null; listPrice: number | null; store: string | null; storeCount: number; prevPrice: number | null;
  total?: number; borrowed?: boolean;
};

const ACTIVE = sql`l.match_status IN ('auto','approved') AND st.active`;
const HAS_LISTING = sql`EXISTS (SELECT 1 FROM listings x WHERE x.volume_id = v.id AND x.match_status IN ('auto','approved'))`;
/** Sunucuya inmemiş kapak yalnızca next.config'te izinli sunuculardan gösterilir. */
export const COVER = sql`coalesce('/kapak/' || v.cover_file, CASE WHEN v.cover_url LIKE 'https://img.kitapyurdu.com/%' OR v.cover_url LIKE 'https://i.dr.com.tr/%' THEN v.cover_url END)`;
/** Kendi kapağı olmayan ciltte, aynı serinin numaraca en yakın kapağı gösterilir. */
const SIBLING = sql`(SELECT coalesce('/kapak/' || n.cover_file, n.cover_url) FROM volumes n WHERE n.series_id = v.series_id AND n.id <> v.id
  AND (n.cover_file IS NOT NULL OR n.cover_url LIKE 'https://img.kitapyurdu.com/%' OR n.cover_url LIKE 'https://i.dr.com.tr/%') ORDER BY abs(n.number - v.number), n.id LIMIT 1)`;
const FREE_SHIPPING = sql`coalesce(l.shipping_fee, CASE WHEN l.price >= st.free_shipping_threshold THEN 0 ELSE st.shipping_fee END) = 0`;

/** offer: en ucuz teklifi seçerken ilanlara uygulanacak ek koşul (mağaza, kargo). prevPrice: 24 saat önceki en düşük fiyat. */
const cards = (offer: SQL = sql`true`) => sql`
  SELECT v.id, v.slug, v.number, v.label, s.title AS "seriesTitle", s.slug AS "seriesSlug", p.name AS publisher, s.author, v.isbn,
         coalesce(${COVER}, ${SIBLING}) AS "coverUrl", ${COVER} IS NULL AS "borrowed", v.release_date::text AS "releaseDate",
         b.price, b.list_price AS "listPrice", b.store, coalesce(c.n, 0)::int AS "storeCount", pr.price AS "prevPrice",
         count(*) OVER ()::int AS total
  FROM volumes v
  JOIN series s ON s.id = v.series_id
  JOIN publishers p ON p.id = s.publisher_id AND p.allowed AND ${HAS_LISTING}
  LEFT JOIN LATERAL (
    SELECT l.price, l.list_price, st.name AS store FROM listings l JOIN stores st ON st.id = l.store_id
    WHERE l.volume_id = v.id AND l.in_stock AND ${ACTIVE} AND ${offer} ORDER BY l.price, l.id LIMIT 1
  ) b ON true
  LEFT JOIN LATERAL (
    SELECT count(DISTINCT l.store_id) AS n FROM listings l JOIN stores st ON st.id = l.store_id
    WHERE l.volume_id = v.id AND l.in_stock AND ${ACTIVE}
  ) c ON true
  LEFT JOIN LATERAL (
    SELECT min(h.price) AS price FROM listings l JOIN stores st ON st.id = l.store_id
    JOIN LATERAL (
      SELECT ph.price, ph.in_stock FROM price_history ph
      WHERE ph.listing_id = l.id AND ph.recorded_at <= now() - interval '24 hours'
      ORDER BY ph.recorded_at DESC, ph.id DESC LIMIT 1
    ) h ON h.in_stock
    WHERE l.volume_id = v.id AND ${ACTIVE}
  ) pr ON true`;

const ORDER: Record<SortKey, SQL> = {
  populer: sql`s.popularity DESC, s.id, v.number`,
  ucuz: sql`b.price ASC NULLS LAST, v.id`,
  indirim: sql`(1 - b.price::float / nullif(b.list_price, 0)) DESC NULLS LAST, v.id`,
  yeni: sql`v.release_date DESC NULLS LAST, v.id`,
};

export const PAGE_SIZE = 24;
const inList = (xs: string[]) => sql.join(xs.map((x) => sql`${x}`), sql`, `);

export async function listVolumes(f: Filters) {
  const conds: SQL[] = searchTokens(f.q).map((t) =>
    /^\d+$/.test(t)
      ? sql`(' ' || v.search_text || ' ') LIKE ${`% ${t} %`}`
      : sql`v.search_text LIKE ${`%${t}%`}`);
  const offer: SQL[] = [sql`true`];
  if (f.magaza.length) offer.push(sql`st.slug IN (${inList(f.magaza)})`);
  if (f.kargo) offer.push(FREE_SHIPPING);
  if (f.yayinevi.length) conds.push(sql`p.slug IN (${inList(f.yayinevi)})`);
  if (f.tur.length) conds.push(sql`EXISTS (SELECT 1 FROM series_genres sg JOIN genres g ON g.id = sg.genre_id WHERE sg.series_id = s.id AND g.slug IN (${inList(f.tur)}))`);
  if (f.bitti) conds.push(sql`s.status = 'completed'`);
  if (f.min !== null) conds.push(sql`b.price >= ${f.min * 100}`);
  if (f.max !== null) conds.push(sql`b.price <= ${f.max * 100}`);
  if (f.stok || f.kargo || f.magaza.length) conds.push(sql`b.price IS NOT NULL`);
  const where = conds.length ? sql`WHERE ${sql.join(conds, sql` AND `)}` : sql``;
  const items = await rows<VolumeCard>(sql`${cards(sql.join(offer, sql` AND `))} ${where}
    ORDER BY ${ORDER[f.sort]} LIMIT ${PAGE_SIZE} OFFSET ${(f.page - 1) * PAGE_SIZE}`);
  return { items, total: items[0]?.total ?? 0 };
}

export type Option = { slug: string; name: string; n: number };
export async function filterOptions() {
  const [yayinevi, tur, magaza, [kargo]] = await Promise.all([
    rows<Option>(sql`SELECT p.slug, p.name, count(*)::int AS n FROM publishers p JOIN series s ON s.publisher_id = p.id JOIN volumes v ON v.series_id = s.id
      WHERE p.allowed AND ${HAS_LISTING} GROUP BY p.id ORDER BY n DESC`),
    rows<Option>(sql`SELECT g.slug, g.name, count(*)::int AS n FROM genres g JOIN series_genres sg ON sg.genre_id = g.id JOIN series s ON s.id = sg.series_id
      JOIN publishers p ON p.id = s.publisher_id AND p.allowed JOIN volumes v ON v.series_id = s.id WHERE ${HAS_LISTING} GROUP BY g.id ORDER BY n DESC`),
    rows<Option>(sql`SELECT st.slug, st.name, count(DISTINCT l.volume_id)::int AS n FROM stores st JOIN listings l ON l.store_id = st.id
      WHERE ${ACTIVE} AND l.in_stock GROUP BY st.id ORDER BY st.id`),
    rows<{ any: boolean }>(sql`SELECT EXISTS (SELECT 1 FROM listings l JOIN stores st ON st.id = l.store_id WHERE ${ACTIVE} AND l.in_stock AND ${FREE_SHIPPING}) AS any`),
  ]);
  return { yayinevi, tur, magaza, kargo: kargo.any };
}

export const topDrops = (limit: number) => rows<VolumeCard>(sql`
  ${cards()} WHERE b.price < pr.price ORDER BY b.price::float / pr.price, v.id LIMIT ${limit}`);

export const newest = (limit: number) => rows<VolumeCard>(sql`
  ${cards()} WHERE v.release_date <= current_date
  -- Sonraki cildi daha önce çıkmışsa bu yeni cilt değil, yeniden baskıdır.
  AND NOT EXISTS (SELECT 1 FROM volumes n WHERE n.series_id = v.series_id AND n.number > v.number AND n.release_date < v.release_date)
  ORDER BY v.release_date DESC, v.id LIMIT ${limit}`);

export type SeriesCard = { slug: string; title: string; coverUrl: string | null; publisher: string; volumes: number; minPrice: number | null };
export const popularSeries = (limit: number) => rows<SeriesCard>(sql`
  SELECT s.slug, s.title, p.name AS publisher, count(DISTINCT v.id)::int AS volumes,
         (array_agg(${COVER} ORDER BY v.number) FILTER (WHERE ${COVER} IS NOT NULL))[1] AS "coverUrl",
         min(l.price) FILTER (WHERE l.in_stock AND ${ACTIVE}) AS "minPrice"
  FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed
  JOIN volumes v ON v.series_id = s.id
  JOIN listings l ON l.volume_id = v.id JOIN stores st ON st.id = l.store_id
  GROUP BY s.id, p.name ORDER BY s.popularity DESC, s.id LIMIT ${limit}`);

export type ShelfSeries = {
  id: number; slug: string; title: string; author: string | null; publisher: string; publisherSlug: string; shelf: string; description: string | null; completed: boolean;
  volumes: number; first: string; coverUrl: string | null; tone: string | null; minPrice: number | null; searchText: string;
};
/** Kitaplıktaki tüm seriler; kapak ilk ciltten gelir. */
export const shelfSeries = (publisher?: string) => rows<ShelfSeries>(sql`
  SELECT s.id, s.slug, s.title, s.author, p.name AS publisher, p.slug AS "publisherSlug", coalesce(s.shelf, 'Diğer') AS shelf, s.description, s.status = 'completed' AS completed,
    count(v.id)::int AS volumes,
    (array_agg(v.slug ORDER BY v.number))[1] AS first,
    (array_agg(${COVER} ORDER BY v.number) FILTER (WHERE ${COVER} IS NOT NULL))[1] AS "coverUrl",
    (array_agg(v.tone ORDER BY v.number) FILTER (WHERE v.tone IS NOT NULL))[1] AS tone,
    min(m.price) AS "minPrice", (array_agg(v.search_text))[1] AS "searchText"
  FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed
  JOIN volumes v ON v.series_id = s.id AND ${HAS_LISTING}
  LEFT JOIN LATERAL (SELECT min(l.price) AS price FROM listings l JOIN stores st ON st.id = l.store_id WHERE l.volume_id = v.id AND l.in_stock AND ${ACTIVE}) m ON true
  ${publisher ? sql`WHERE p.slug = ${publisher}` : sql``}
  GROUP BY s.id, p.name, p.slug`);

export type PublisherCard = { slug: string; name: string; series: number; volumes: number; minPrice: number | null; covers: string[] };
/** Yayınevleri ve vitrinlerindeki en popüler serilerin kapakları */
export const listPublishers = cache(() => rows<PublisherCard>(sql`
  SELECT x.slug, x.name, count(*)::int AS series, sum(x.volumes)::int AS volumes, min(x.price) AS "minPrice",
    coalesce((array_agg(x.cover ORDER BY x.popularity DESC) FILTER (WHERE x.cover IS NOT NULL))[1:5], '{}') AS covers
  FROM (
    SELECT p.slug, p.name, s.id, s.popularity, count(v.id) AS volumes,
      (array_agg(${COVER} ORDER BY v.number) FILTER (WHERE ${COVER} IS NOT NULL))[1] AS cover,
      min((SELECT min(l.price) FROM listings l JOIN stores st ON st.id = l.store_id WHERE l.volume_id = v.id AND l.in_stock AND ${ACTIVE})) AS price
    FROM publishers p JOIN series s ON s.publisher_id = p.id AND p.allowed JOIN volumes v ON v.series_id = s.id AND ${HAS_LISTING}
    GROUP BY p.slug, p.name, s.id
  ) x GROUP BY x.slug, x.name ORDER BY sum(x.volumes) DESC, x.name`));

export const getVolume = cache(async (slug: string) =>
  (await rows<VolumeCard>(sql`${cards()} WHERE v.slug = ${slug}`))[0] ?? null);

export const seriesVolumes = cache((seriesSlug: string) => rows<VolumeCard>(sql`
  ${cards()} WHERE s.slug = ${seriesSlug} ORDER BY v.number, v.id`));

export type SeriesInfo = { id: number; slug: string; title: string; author: string | null; publisher: string; publisherSlug: string; status: string; shelf: string | null; description: string | null; genres: string[] };
export const getSeries = cache(async (slug: string) => (await rows<SeriesInfo>(sql`
  SELECT s.id, s.slug, s.title, s.author, p.name AS publisher, p.slug AS "publisherSlug", s.status::text AS status, s.shelf, s.description,
    coalesce((SELECT json_agg(g.name ORDER BY g.name) FROM series_genres sg JOIN genres g ON g.id = sg.genre_id WHERE sg.series_id = s.id), '[]'::json) AS genres
  FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed
  WHERE s.slug = ${slug} AND EXISTS (SELECT 1 FROM volumes v WHERE v.series_id = s.id AND ${HAS_LISTING})`))[0] ?? null);

export type SeriesOffer = { listingId: number; volumeId: number; storeId: number; store: string; price: number; fee: number | null; freeThreshold: number | null };
export const seriesOffers = (seriesId: number) => rows<SeriesOffer>(sql`
  SELECT DISTINCT ON (l.volume_id, l.store_id) l.id AS "listingId", l.volume_id AS "volumeId", st.id AS "storeId", st.name AS store, l.price,
         st.shipping_fee AS fee, st.free_shipping_threshold AS "freeThreshold"
  FROM listings l JOIN stores st ON st.id = l.store_id JOIN volumes v ON v.id = l.volume_id
  WHERE v.series_id = ${seriesId} AND l.in_stock AND ${ACTIVE} ORDER BY l.volume_id, l.store_id, l.price`);

export type Offer = {
  id: number; storeId: number; store: string; price: number; listPrice: number | null; inStock: boolean;
  shipping: number | null; total: number | null; freeThreshold: number | null; lastSeen: string;
};
export async function offersFor(volumeId: number): Promise<Offer[]> {
  const raw = await rows<Omit<Offer, "shipping" | "total"> & { listingShipping: number | null; storeShipping: number | null }>(sql`
    SELECT l.id, st.id AS "storeId", st.name AS store, l.price, l.list_price AS "listPrice", l.in_stock AS "inStock",
           l.shipping_fee AS "listingShipping", st.shipping_fee AS "storeShipping",
           st.free_shipping_threshold AS "freeThreshold",
           extract(epoch FROM l.last_seen_at)::text AS "lastSeen"
    FROM listings l JOIN stores st ON st.id = l.store_id WHERE l.volume_id = ${volumeId} AND ${ACTIVE}`);
  return raw
    .map((o) => { const shipping = shippingFor(o); return { ...o, shipping, total: shipping === null ? null : o.price + shipping }; })
    .sort(compareOffers);
}

export type HistoryRow = { storeId: number; store: string; listingId: number; price: number; inStock: boolean; at: number };
/** Son 90 günün kayıtları + her ilanın pencere öncesindeki son kaydı. */
export const historyFor = (volumeId: number) => rows<HistoryRow>(sql`
  SELECT st.id AS "storeId", st.name AS store, l.id AS "listingId", h.price, h.in_stock AS "inStock",
         (extract(epoch FROM h.recorded_at) * 1000)::float8 AS at
  FROM listings l JOIN stores st ON st.id = l.store_id JOIN price_history h ON h.listing_id = l.id
  WHERE l.volume_id = ${volumeId} AND ${ACTIVE} AND h.recorded_at >= coalesce(
    (SELECT max(o.recorded_at) FROM price_history o WHERE o.listing_id = l.id AND o.recorded_at < now() - interval '90 days'),
    now() - interval '90 days')
  ORDER BY h.recorded_at, h.id`);

export const dropPct = (v: VolumeCard) => (v.price === null ? 0 : discountPct(v.price, v.prevPrice));
export const labelPct = (v: VolumeCard) => (v.price === null ? 0 : discountPct(v.price, v.listPrice));
