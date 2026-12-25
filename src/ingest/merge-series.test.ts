import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, describe, expect, it } from "vitest";
import { rows } from "@/db/client";
import * as s from "@/db/schema";
import { mergeDuplicateSeries } from "./merge-series";
import { mergeRedirects, SERIES_MERGES, SERIES_RENAMES } from "./series-merges";

const db = drizzle(new PGlite(), { schema: s });

describe("tekrar eden serileri birleştirme", () => {
  beforeAll(async () => {
    await migrate(db, { migrationsFolder: path.resolve("drizzle") });
    (globalThis as { __mfDb?: unknown }).__mfDb = Promise.resolve({ db });
    await db.execute(sql`
      INSERT INTO publishers (id, slug, name) VALUES (901, 'yayin', 'Yayın');
    `);
    await db.execute(sql`INSERT INTO stores (id, slug, name, homepage, adapter_key, source_type) VALUES (901, 'm', 'M', 'x', 'm', 'scrape')`);
    await db.execute(sql`INSERT INTO series (id, slug, title, publisher_id, author) VALUES
      (901, 'ana', 'Ana', 901, NULL), (902, 'ana-5-ek', 'Ana 5 Ek', 901, 'Yazar'), (903, 'ana-7-ek', 'Ana 7 Ek', 901, NULL), (904, 'eski-ad', 'Eski Ad', 901, NULL)`);
    await db.execute(sql`INSERT INTO volumes (id, series_id, number, slug, isbn, cover_url, search_text) VALUES
      (901, 901, 5, 'ana-cilt-5', NULL, NULL, 'ana 5'), (902, 902, 0, 'ana-5-ek-tek-cilt', '9786059520942', 'k.jpg', 'ana 5 ek'),
      (903, 903, 0, 'ana-7-ek-tek-cilt', '9786059520959', NULL, 'ana 7 ek'), (904, 904, 2, 'eski-ad-cilt-2', NULL, NULL, 'eski')`);
    await db.execute(sql`INSERT INTO listings (id, store_id, volume_id, external_id, url, raw_title, price, match_status) VALUES
      (901, 901, 901, 'a', 'x', 'Ana 5', 100, 'auto'), (902, 901, 902, 'b', 'x', 'Ana 5 Ek', 90, 'auto'), (903, 901, 903, 'c', 'x', 'Ana 7 Ek', 90, 'auto')`);
    await db.execute(sql`INSERT INTO price_history (listing_id, price, in_stock) VALUES (902, 90, true)`);
    await db.execute(sql`INSERT INTO users (id, email) VALUES ('00000000-0000-4000-8000-000000000001', 'a@x'), ('00000000-0000-4000-8000-000000000002', 'b@x')`);
    await db.execute(sql`INSERT INTO collection_items (user_id, volume_id, read) VALUES
      ('00000000-0000-4000-8000-000000000001', 901, false), ('00000000-0000-4000-8000-000000000001', 902, true), ('00000000-0000-4000-8000-000000000002', 902, false)`);
    await db.execute(sql`INSERT INTO volume_reviews (user_id, volume_id, body) VALUES ('00000000-0000-4000-8000-000000000002', 902, 'güzel')`);
    await db.execute(sql`INSERT INTO favorites (user_id, series_id) VALUES ('00000000-0000-4000-8000-000000000001', 902), ('00000000-0000-4000-8000-000000000001', 903)`);
    await db.execute(sql`INSERT INTO book_notes (user_id, series_id, items) VALUES
      ('00000000-0000-4000-8000-000000000001', 901, '[1]'), ('00000000-0000-4000-8000-000000000001', 902, '[2]')`);
    await db.execute(sql`INSERT INTO threads (id, series_id, volume_id, kind, title) VALUES (901, 901, 901, 'release', 'A'), (902, 902, 902, 'release', 'B'), (903, 903, NULL, 'discussion', 'C')`);
  }, 30_000);

  it("ilan, geçmiş ve kullanıcı kayıtlarını kaybetmeden taşır; ikinci çalışmada dokunmaz", async () => {
    const run = () => mergeDuplicateSeries(
      [{ to: "ana", aliases: ["Ek"], volumes: { "ana-5-ek-tek-cilt": 5, "ana-7-ek-tek-cilt": 7 } }, { to: "yok" }],
      [{ from: "eski-ad", slug: "yeni-ad", title: "Yeni Ad" }], "test");
    expect(await run()).toEqual({ moved: 2, removed: 2, missing: ["yok"] });
    expect(await rows(sql`SELECT slug, author, aliases FROM series ORDER BY id`)).toEqual([
      { slug: "ana", author: "Yazar", aliases: ["Ek"] }, { slug: "yeni-ad", author: null, aliases: [] }]);
    expect(await rows(sql`SELECT slug, number, isbn, cover_url AS c FROM volumes ORDER BY id`)).toEqual([
      { slug: "ana-cilt-5", number: 5, isbn: "9786059520942", c: "k.jpg" }, { slug: "ana-cilt-7", number: 7, isbn: "9786059520959", c: null },
      { slug: "yeni-ad-cilt-2", number: 2, isbn: null, c: null }]);
    expect(await rows(sql`SELECT volume_id AS v FROM listings ORDER BY id`)).toEqual([{ v: 901 }, { v: 901 }, { v: 903 }]);
    expect(await rows(sql`SELECT volume_id AS v, read FROM collection_items ORDER BY user_id`)).toEqual([{ v: 901, read: true }, { v: 901, read: false }]);
    expect(await rows(sql`SELECT volume_id AS v FROM volume_reviews`)).toEqual([{ v: 901 }]);
    expect(await rows(sql`SELECT series_id AS s FROM favorites`)).toEqual([{ s: 901 }]);
    expect(await rows(sql`SELECT series_id AS s, items FROM book_notes`)).toEqual([{ s: 901, items: [1, 2] }]);
    expect(await rows(sql`SELECT series_id AS s, volume_id AS v FROM threads ORDER BY id`)).toEqual([{ s: 901, v: 901 }, { s: 901, v: null }, { s: 901, v: null }]);
    expect(await rows(sql`SELECT count(*)::int AS n FROM price_history`)).toEqual([{ n: 1 }]);
    expect(await rows(sql`SELECT jsonb_array_length(details) AS n FROM catalog_fixes`)).toEqual([{ n: 2 }]);
    expect(await run()).toBeNull();
  });

  it("yönlendirmeler kalan sayfalara gider, kalan sayfayı gizlemez", () => {
    const r = mergeRedirects();
    const from = new Set(r.map((x) => x.source));
    expect(from.size).toBe(r.length);
    expect(r).toContainEqual({ source: "/seri/noragami-5-basibos-tanri", destination: "/seri/noragami", permanent: true });
    expect(r).toContainEqual({ source: "/manga/noragami-5-basibos-tanri-tek-cilt", destination: "/manga/noragami-cilt-5", permanent: true });
    const gone = new Set(SERIES_RENAMES.map((x) => x.from));
    for (const m of SERIES_MERGES) if (!gone.has(m.to)) expect(from.has(`/seri/${m.to}`), m.to).toBe(false);
    for (const x of r) expect(from.has(x.destination), x.destination).toBe(false);
  });
});
