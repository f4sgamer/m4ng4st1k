import { sql, type SQL } from "drizzle-orm";
import { getDb, rowsOn, type Db } from "@/db/client";
import { fold } from "@/lib/text";
import { MERGE_KEY, SERIES_MERGES, SERIES_RENAMES, volumeSlug, type SeriesMerge } from "./series-merges";

type Tx = Pick<Db, "execute">;
type Vol = { id: number; seriesId: number; seriesSlug: string; number: number; label: string | null; slug: string; isbn: string | null; isSet: boolean };

const VOL = sql`SELECT v.id, v.series_id AS "seriesId", s.slug AS "seriesSlug", v.number, v.label, v.slug, v.isbn, v.is_set AS "isSet" FROM volumes v JOIN series s ON s.id = v.series_id`;
const seriesId = async (tx: Tx, slug: string) => (await rowsOn<{ id: number }>(tx, sql`SELECT id FROM series WHERE slug = ${slug}`))[0]?.id;

/** Kullanıcı başına tek kayıt tutan tablolar: hedefte kaydı olmayanlar taşınır, kalan kopyalar silinir. */
async function movePerUser(tx: Tx, table: SQL, col: SQL, from: number, to: number) {
  await tx.execute(sql`UPDATE ${table} x SET ${col} = ${to} WHERE x.${col} = ${from}
    AND NOT EXISTS (SELECT 1 FROM ${table} y WHERE y.${col} = ${to} AND y.user_id = x.user_id)`);
  await tx.execute(sql`DELETE FROM ${table} WHERE ${col} = ${from}`);
}

/**
 * `from` cildini `to` cildine katar: ilanlar, fiyat geçmişi ve bütün kullanıcı kayıtları taşınır.
 * ai_match_logs bilerek taşınmaz: "seri/cilt açtı" kaydı kalan seriyi gösterirse geri alma onu bozardı.
 */
async function mergeVolume(tx: Tx, from: Vol, to: Vol, takeCover: boolean) {
  const f = from.id, t = to.id;
  await tx.execute(sql`UPDATE listings SET volume_id = ${t} WHERE volume_id = ${f}`);
  await tx.execute(sql`UPDATE match_candidates m SET volume_id = ${t} WHERE m.volume_id = ${f}
    AND NOT EXISTS (SELECT 1 FROM match_candidates o WHERE o.volume_id = ${t} AND o.listing_id = m.listing_id)`);
  await tx.execute(sql`UPDATE collection_items a SET read = a.read OR b.read, paid_price = coalesce(a.paid_price, b.paid_price)
    FROM collection_items b WHERE a.volume_id = ${t} AND b.volume_id = ${f} AND a.user_id = b.user_id`);
  for (const table of [sql`collection_items`, sql`wishlist_items`, sql`price_alerts`, sql`volume_reviews`]) await movePerUser(tx, table, sql`volume_id`, f, t);
  await tx.execute(sql`UPDATE market_listings SET volume_id = ${t}, series_id = ${to.seriesId} WHERE volume_id = ${f}`);
  await tx.execute(sql`UPDATE market_saved_searches SET volume_id = ${t}, series_id = CASE WHEN series_id IS NULL THEN NULL ELSE ${to.seriesId}::int END WHERE volume_id = ${f}`);
  await tx.execute(sql`UPDATE partner_click_events SET volume_id = ${t} WHERE volume_id = ${f}`);
  // Cilt başına tek "çıkış günü" sohbeti olabilir; ikincisi mesajlarıyla birlikte seri sohbeti olarak kalır.
  await tx.execute(sql`UPDATE threads SET series_id = ${to.seriesId},
      volume_id = CASE WHEN kind = 'release' AND EXISTS (SELECT 1 FROM threads o WHERE o.volume_id = ${t} AND o.kind = 'release') THEN NULL ELSE ${t}::int END
    WHERE volume_id = ${f}`);
  const [x] = await rowsOn<Record<string, string | null>>(tx, sql`SELECT isbn, amazon_asin, cover_url, cover_file, tone, release_date::text AS release_date FROM volumes WHERE id = ${f}`);
  await tx.execute(sql`DELETE FROM volumes WHERE id = ${f}`);
  if (takeCover && (x.cover_file || x.cover_url)) await tx.execute(sql`UPDATE volumes SET cover_file = NULL, cover_url = NULL WHERE id = ${t}`);
  await tx.execute(sql`UPDATE volumes SET isbn = coalesce(isbn, ${x.isbn}), amazon_asin = coalesce(amazon_asin, ${x.amazon_asin}),
      release_date = coalesce(release_date, ${x.release_date}::date),
      tone = CASE WHEN cover_file IS NULL AND cover_url IS NULL THEN ${x.tone} ELSE tone END,
      cover_file = CASE WHEN cover_file IS NULL AND cover_url IS NULL THEN ${x.cover_file} ELSE cover_file END,
      cover_url = coalesce(cover_url, ${x.cover_url})
    WHERE id = ${t}`);
}

/** Ciltleri taşındıktan sonra boş kalan seriyi, takipçi ve notlarını hedefe aktarıp kaldırır. */
async function absorbSeries(tx: Tx, from: number, to: number): Promise<boolean> {
  if ((await rowsOn(tx, sql`SELECT 1 FROM volumes WHERE series_id = ${from} LIMIT 1`)).length) return false;
  await movePerUser(tx, sql`favorites`, sql`series_id`, from, to);
  // Aynı kullanıcının iki seride de notu varsa öğeler tek defterde toplanır.
  await tx.execute(sql`UPDATE book_notes a SET items = a.items || b.items, rating = coalesce(a.rating, b.rating)
    FROM book_notes b WHERE a.series_id = ${to} AND b.series_id = ${from} AND a.user_id = b.user_id`);
  await movePerUser(tx, sql`book_notes`, sql`series_id`, from, to);
  for (const table of [sql`market_listings`, sql`market_saved_searches`, sql`news_items`, sql`partner_click_events`, sql`threads`])
    await tx.execute(sql`UPDATE ${table} SET series_id = ${to} WHERE series_id = ${from}`);
  await tx.execute(sql`UPDATE series a SET popularity = greatest(a.popularity, b.popularity), author = coalesce(a.author, b.author),
      description = coalesce(a.description, b.description) FROM series b WHERE a.id = ${to} AND b.id = ${from}`);
  await tx.execute(sql`DELETE FROM series WHERE id = ${from}`);
  return true;
}

/** Cilt adreslerini ve arama metnini serinin güncel adına göre yeniler. */
async function refreshVolume(tx: Tx, id: number) {
  const [v] = await rowsOn<Vol & { title: string; aliases: string[]; author: string | null; publisher: string }>(tx, sql`
    SELECT v.id, v.number, v.label, v.slug, v.isbn, v.is_set AS "isSet", s.slug AS "seriesSlug", s.title, s.aliases, s.author, p.name AS publisher
    FROM volumes v JOIN series s ON s.id = v.series_id JOIN publishers p ON p.id = s.publisher_id WHERE v.id = ${id}`);
  // Kutulu setin adresi zaten kendine özgüdür; değiştirilmez.
  let slug = v.isSet ? v.slug : v.label && v.number ? `${v.seriesSlug}-cilt-${v.label}` : volumeSlug(v.seriesSlug, v.number);
  if ((await rowsOn(tx, sql`SELECT 1 FROM volumes WHERE slug = ${slug} AND id <> ${id}`)).length) slug += `-${id}`;
  await tx.execute(sql`UPDATE volumes SET slug = ${slug},
    search_text = ${fold(`${v.title} ${v.aliases.join(" ")} ${v.label ?? (v.number || "")} ${v.author ?? ""} ${v.publisher}`)} WHERE id = ${id}`);
}

export type MergeResult = { moved: number; removed: number; missing: string[] };

/**
 * Tekrar eden serileri birleştirir. Tek işlemde ve yalnızca bir kez çalışır (catalog_fixes): sonradan açılan aynı adresli
 * gerçek bir cilt yanlışlıkla taşınmaz. Hata olursa hiçbir şey değişmez ve yayına alma sürer. Daha önce uygulandıysa null döner.
 */
export async function mergeDuplicateSeries(merges: SeriesMerge[] = SERIES_MERGES, renames = SERIES_RENAMES, key = MERGE_KEY): Promise<MergeResult | null> {
  const db = await getDb();
  try {
    return await db.transaction(async (tx) => {
      if ((await rowsOn(tx, sql`INSERT INTO catalog_fixes (key) VALUES (${key}) ON CONFLICT DO NOTHING RETURNING key`)).length === 0) return null;
      const res: MergeResult = { moved: 0, removed: 0, missing: [] };
      const log: object[] = [];
      for (const m of merges) {
        const to = await seriesId(tx, m.to);
        if (!to) { res.missing.push(m.to); continue; }
        if (m.title) await tx.execute(sql`UPDATE series SET title = ${m.title} WHERE id = ${to}`);
        for (const a of m.aliases ?? [])
          await tx.execute(sql`UPDATE series SET aliases = array_append(aliases, ${a}) WHERE id = ${to} AND NOT (${a} = ANY(aliases))`);

        const todo: { v: Vol; number: number }[] = [];
        for (const [slug, number] of Object.entries(m.volumes ?? {})) {
          const [v] = await rowsOn<Vol>(tx, sql`${VOL} WHERE v.slug = ${slug}`);
          if (v) todo.push({ v, number }); else res.missing.push(slug);
        }
        for (const s of m.all ?? []) {
          const vs = await rowsOn<Vol>(tx, sql`${VOL} WHERE s.slug = ${s} ORDER BY v.number`);
          if (!vs.length) res.missing.push(s);
          todo.push(...vs.map((v) => ({ v, number: v.number })));
        }
        for (const { v, number } of todo) {
          const same = v.isSet ? sql`v.is_set AND v.label = ${v.label}` : sql`NOT v.is_set AND v.number = ${number}`;
          const [t] = await rowsOn<Vol>(tx, sql`${VOL} WHERE v.series_id = ${to} AND v.id <> ${v.id} AND ${same}`);
          const listings = await rowsOn<{ id: number }>(tx, sql`SELECT id FROM listings WHERE volume_id = ${v.id}`);
          log.push({ slug: v.slug, series: v.seriesSlug, number: v.number, label: v.label, isbn: v.isbn, to: m.to, toNumber: number, merged: !!t, listings: listings.map((l) => l.id) });
          if (t) await mergeVolume(tx, v, t, !!m.takeCover);
          else {
            await tx.execute(sql`UPDATE volumes SET series_id = ${to}, number = ${number} WHERE id = ${v.id}`);
            for (const table of [sql`market_listings`, sql`threads`]) await tx.execute(sql`UPDATE ${table} SET series_id = ${to} WHERE volume_id = ${v.id}`);
            await refreshVolume(tx, v.id);
          }
          res.moved++;
        }
        for (const from of new Set(todo.map((x) => x.v.seriesId))) if (from !== to && (await absorbSeries(tx, from, to))) res.removed++;
      }
      for (const r of renames) {
        const id = await seriesId(tx, r.from);
        if (!id) { res.missing.push(r.from); continue; }
        if (await seriesId(tx, r.slug)) { res.missing.push(r.slug); continue; }
        await tx.execute(sql`UPDATE series SET slug = ${r.slug}, title = ${r.title} WHERE id = ${id}`);
        for (const v of await rowsOn<{ id: number }>(tx, sql`SELECT id FROM volumes WHERE series_id = ${id}`)) await refreshVolume(tx, v.id);
      }
      await tx.execute(sql`UPDATE catalog_fixes SET details = ${JSON.stringify(log)}::jsonb WHERE key = ${key}`);
      return res;
    });
  } catch (e) {
    console.error("Tekrar eden seriler birleştirilemedi, katalog değişmedi:", e);
    return null;
  }
}
