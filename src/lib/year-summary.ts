import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { ACTIVE, COVER } from "@/db/queries";

/** Kullanıcının bir yıllık manga özeti (Mangastik Yıllık Özet). Yalnızca o yıl rafa eklenen ciltlere bakar. */
export type YearSummary = {
  year: number;
  added: number;
  series: number;
  newSeries: number;
  readOfAdded: number;
  /** Girilen ödeme tutarları (kuruş) */
  paid: number;
  /** Ödeme girilmeyen ciltlerin bugünkü en ucuz fiyatı (kuruş) */
  estimated: number;
  publishers: number;
  topPublisher: { name: string; n: number } | null;
  topSeries: { title: string; slug: string; n: number; coverUrl: string | null }[];
  topGenre: { name: string; n: number } | null;
  busiestMonth: { month: number; n: number } | null;
  monthly: number[];
  first: { name: string; slug: string; coverUrl: string | null; at: string } | null;
  last: { name: string; slug: string; coverUrl: string | null; at: string } | null;
  completedSeries: string[];
  rarest: { name: string; slug: string; owners: number; coverUrl: string | null } | null;
  reviews: number;
  posts: number;
  helpful: number;
  /** Bu yıl en az 1 cilt ekleyen kullanıcıların yüzde kaçından fazla cilt ekledi (0–100) */
  percentile: number;
};

export const MONTHS_TR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

/** Geçerli yıl aralığı: üyeliğin başladığı yıldan bu yıla. */
export function cleanYear(v: unknown, now = new Date()): number {
  const y = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  const cur = now.getUTCFullYear();
  return Number.isInteger(y) && y >= 2020 && y <= cur ? y : cur;
}

/** Kısa, paylaşılabilir "kişilik" etiketi. */
export function yearPersona(s: Pick<YearSummary, "added" | "series" | "newSeries" | "readOfAdded" | "completedSeries" | "reviews">): { title: string; line: string } {
  if (s.added === 0) return { title: "Sessiz Yıl", line: "Bu yıl rafa yeni cilt eklemedin. Seneye ilk cilt seninle!" };
  if (s.completedSeries.length >= 2) return { title: "Seri Bitirici", line: `${s.completedSeries.length} seriyi baştan sona tamamladın.` };
  if (s.reviews >= 5) return { title: "Baskı Eleştirmeni", line: `${s.reviews} cildin baskısını değerlendirip topluluğa yol gösterdin.` };
  if (s.newSeries >= 5) return { title: "Kaşif Okur", line: `${s.newSeries} yeni seriye başladın; zevkin her yöne açık.` };
  if (s.added >= 50) return { title: "Raf Canavarı", line: `${s.added} cilt! Rafların bunu kaldırıyor mu?` };
  if (s.added > 0 && s.readOfAdded / s.added >= 0.8) return { title: "Biriktirmeyen Okur", line: "Aldığını okuyorsun; okunmamış yığının yok denecek kadar az." };
  if (s.series <= 2 && s.added >= 5) return { title: "Sadık Takipçi", line: "Az ama öz: sevdiğin seriden kopmadın." };
  return { title: "Manga Tutkunu", line: `${s.series} seriden ${s.added} cilt — güzel bir yıl.` };
}

/** Kullanıcının rafa cilt eklediği yıllar (en yeni önce); hiç yoksa bu yıl. */
export async function activeYears(userId: string): Promise<number[]> {
  const list = await rows<{ y: number }>(sql`
    SELECT DISTINCT extract(year FROM created_at AT TIME ZONE 'Europe/Istanbul')::int AS y FROM collection_items WHERE user_id = ${userId} ORDER BY y DESC`);
  const cur = new Date().getUTCFullYear();
  const ys = list.map((r) => r.y).filter((y) => y <= cur);
  return ys.includes(cur) ? ys : [cur, ...ys];
}

/** Hiç etkinliği olmayan (ya da gizli) bir yıl için boş özet. */
export function emptyYear(year: number): YearSummary {
  return {
    year, added: 0, series: 0, newSeries: 0, readOfAdded: 0, paid: 0, estimated: 0, publishers: 0, topPublisher: null, topSeries: [],
    topGenre: null, busiestMonth: null, monthly: Array(12).fill(0), first: null, last: null, completedSeries: [], rarest: null,
    reviews: 0, posts: 0, helpful: 0, percentile: 0,
  };
}

export async function yearSummary(userId: string, year: number): Promise<YearSummary> {
  const from = `${year}-01-01`;
  const to = `${year + 1}-01-01`;
  const range = sql`c.created_at >= ${from}::date AND c.created_at < ${to}::date`;

  const [[base], topSeries, monthly, edges, completed, [rare], [community], [pct]] = await Promise.all([
    rows<{
      added: number; series: number; newSeries: number; readOfAdded: number; paid: number; estimated: number; publishers: number;
      topPublisher: string | null; topPublisherN: number | null; topGenre: string | null; topGenreN: number | null;
    }>(sql`
      WITH y AS (
        SELECT c.volume_id, c.read, c.paid_price, c.created_at, v.series_id, s.publisher_id
        FROM collection_items c JOIN volumes v ON v.id = c.volume_id JOIN series s ON s.id = v.series_id
        WHERE c.user_id = ${userId} AND ${range}
      ), tp AS (
        SELECT p.name, count(*)::int AS n FROM y JOIN publishers p ON p.id = y.publisher_id GROUP BY p.name ORDER BY n DESC, p.name LIMIT 1
      ), tg AS (
        SELECT g.name, count(*)::int AS n FROM y JOIN series_genres sg ON sg.series_id = y.series_id JOIN genres g ON g.id = sg.genre_id
        GROUP BY g.name ORDER BY n DESC, g.name LIMIT 1
      )
      SELECT (SELECT count(*)::int FROM y) AS added,
             (SELECT count(DISTINCT series_id)::int FROM y) AS series,
             (SELECT count(DISTINCT y.series_id)::int FROM y WHERE NOT EXISTS (
                SELECT 1 FROM collection_items c2 JOIN volumes v2 ON v2.id = c2.volume_id
                WHERE c2.user_id = ${userId} AND v2.series_id = y.series_id AND c2.created_at < ${from}::date)) AS "newSeries",
             (SELECT count(*)::int FROM y WHERE read) AS "readOfAdded",
             (SELECT coalesce(sum(paid_price), 0)::int FROM y) AS paid,
             (SELECT coalesce(sum(b.price), 0)::int FROM y
                LEFT JOIN LATERAL (SELECT min(l.price) AS price FROM listings l JOIN stores st ON st.id = l.store_id WHERE l.volume_id = y.volume_id AND ${ACTIVE}) b ON true
                WHERE y.paid_price IS NULL) AS estimated,
             (SELECT count(DISTINCT publisher_id)::int FROM y) AS publishers,
             (SELECT name FROM tp) AS "topPublisher", (SELECT n FROM tp) AS "topPublisherN",
             (SELECT name FROM tg) AS "topGenre", (SELECT n FROM tg) AS "topGenreN"`),
    rows<{ title: string; slug: string; n: number; coverUrl: string | null }>(sql`
      SELECT s.title, s.slug, count(*)::int AS n, (array_agg(${COVER} ORDER BY (${COVER}) IS NULL, v.number))[1] AS "coverUrl"
      FROM collection_items c JOIN volumes v ON v.id = c.volume_id JOIN series s ON s.id = v.series_id
      WHERE c.user_id = ${userId} AND ${range}
      GROUP BY s.title, s.slug ORDER BY n DESC, s.title LIMIT 5`),
    rows<{ m: number; n: number }>(sql`
      SELECT extract(month FROM c.created_at AT TIME ZONE 'Europe/Istanbul')::int AS m, count(*)::int AS n
      FROM collection_items c WHERE c.user_id = ${userId} AND ${range} GROUP BY 1`),
    rows<{ edge: string; title: string; number: number; label: string | null; slug: string; coverUrl: string | null; at: string }>(sql`
      (SELECT 'first' AS edge, s.title, v.number, v.label, v.slug, ${COVER} AS "coverUrl", c.created_at::text AS at
       FROM collection_items c JOIN volumes v ON v.id = c.volume_id JOIN series s ON s.id = v.series_id
       WHERE c.user_id = ${userId} AND ${range} ORDER BY c.created_at, v.number LIMIT 1)
      UNION ALL
      (SELECT 'last', s.title, v.number, v.label, v.slug, ${COVER}, c.created_at::text
       FROM collection_items c JOIN volumes v ON v.id = c.volume_id JOIN series s ON s.id = v.series_id
       WHERE c.user_id = ${userId} AND ${range} ORDER BY c.created_at DESC, v.number DESC LIMIT 1)`),
    rows<{ title: string }>(sql`
      SELECT s.title FROM collection_items c JOIN volumes v ON v.id = c.volume_id JOIN series s ON s.id = v.series_id
      WHERE c.user_id = ${userId}
      GROUP BY s.id, s.title
      HAVING count(*) >= (SELECT count(*) FROM volumes vt WHERE vt.series_id = s.id)
         AND max(c.created_at) >= ${from}::date AND max(c.created_at) < ${to}::date
      ORDER BY s.title LIMIT 10`),
    rows<{ title: string; number: number; label: string | null; slug: string; owners: number; coverUrl: string | null }>(sql`
      SELECT s.title, v.number, v.label, v.slug, ${COVER} AS "coverUrl",
             (SELECT count(*)::int FROM collection_items o WHERE o.volume_id = v.id) AS owners
      FROM collection_items c JOIN volumes v ON v.id = c.volume_id JOIN series s ON s.id = v.series_id
      WHERE c.user_id = ${userId} AND ${range}
      ORDER BY owners, s.popularity, v.number LIMIT 1`),
    rows<{ reviews: number; posts: number; helpful: number }>(sql`
      SELECT (SELECT count(*)::int FROM volume_reviews WHERE user_id = ${userId} AND NOT hidden AND created_at >= ${from}::date AND created_at < ${to}::date) AS reviews,
             (SELECT count(*)::int FROM posts WHERE user_id = ${userId} AND NOT hidden AND created_at >= ${from}::date AND created_at < ${to}::date) AS posts,
             (SELECT count(*)::int FROM review_votes rv JOIN volume_reviews r ON r.id = rv.review_id
                WHERE r.user_id = ${userId} AND rv.created_at >= ${from}::date AND rv.created_at < ${to}::date) AS helpful`),
    rows<{ p: number }>(sql`
      WITH per AS (
        SELECT c.user_id, count(*) AS n FROM collection_items c WHERE ${range} GROUP BY c.user_id
      )
      SELECT coalesce(round(100.0 * count(*) FILTER (WHERE n < coalesce((SELECT n FROM per WHERE user_id = ${userId}), 0))
        / nullif(count(*), 0)), 0)::int AS p FROM per`),
  ]);

  const months = Array.from({ length: 12 }, (_, i) => monthly.find((m) => m.m === i + 1)?.n ?? 0);
  const peak = months.reduce((b, n, i) => (n > months[b] ? i : b), 0);
  const name = (e: { title: string; number: number; label: string | null }) =>
    e.number ? `${e.title} ${e.label ?? e.number}. Cilt` : e.title;
  const edge = (k: string) => {
    const e = edges.find((x) => x.edge === k);
    return e ? { name: name(e), slug: e.slug, coverUrl: e.coverUrl, at: e.at } : null;
  };

  return {
    year,
    added: base?.added ?? 0,
    series: base?.series ?? 0,
    newSeries: base?.newSeries ?? 0,
    readOfAdded: base?.readOfAdded ?? 0,
    paid: base?.paid ?? 0,
    estimated: base?.estimated ?? 0,
    publishers: base?.publishers ?? 0,
    topPublisher: base?.topPublisher ? { name: base.topPublisher, n: base.topPublisherN ?? 0 } : null,
    topSeries,
    topGenre: base?.topGenre ? { name: base.topGenre, n: base.topGenreN ?? 0 } : null,
    busiestMonth: months[peak] > 0 ? { month: peak + 1, n: months[peak] } : null,
    monthly: months,
    first: edge("first"),
    last: edge("last"),
    completedSeries: completed.map((c) => c.title),
    rarest: rare ? { name: name(rare), slug: rare.slug, owners: rare.owners, coverUrl: rare.coverUrl } : null,
    reviews: community?.reviews ?? 0,
    posts: community?.posts ?? 0,
    helpful: community?.helpful ?? 0,
    percentile: pct?.p ?? 0,
  };
}
