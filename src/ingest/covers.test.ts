import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { rows } from "@/db/client";
import * as s from "@/db/schema";

const dir = mkdtempSync(path.join(tmpdir(), "kapak-"));
vi.stubEnv("COVER_DIR", dir);
const { downloadCovers, dropSmallCovers, encodeCover, largeCoverUrl } = await import("./covers");

const image = (width: number) => sharp({ create: { width, height: Math.round(width * 1.5), channels: 3, background: "#a33" } }).webp().toBuffer();
const KS = "https://cdn.kitapsec.com/image/urun/1.webp";
const DR = "https://i.dr.com.tr/cache/600x600-0/originals/1.jpg";
const GS = "https://www.gerekliseyler.com.tr/p/naruto-51-kapak_min.jpg?revision=1";
const vol = async (id: number) =>
  (await rows<{ f: string | null; url: string | null; rejected: string[] }>(sql`SELECT cover_file AS f, cover_url AS url, cover_rejected AS rejected FROM volumes WHERE id = ${id}`))[0];

const db = drizzle(new PGlite(), { schema: s });

describe("kapak kalitesi", () => {
  beforeAll(async () => {
    await migrate(db, { migrationsFolder: path.resolve("drizzle") });
    (globalThis as { __mfDb?: unknown }).__mfDb = Promise.resolve({ db });
    await db.execute(sql`INSERT INTO publishers (id, slug, name) VALUES (901, 'yayin', 'Yayın')`);
    await db.execute(sql`INSERT INTO stores (id, slug, name, homepage, adapter_key, source_type) VALUES (901, 'm', 'M', 'x', 'm', 'scrape')`);
    await db.execute(sql`INSERT INTO series (id, slug, title, publisher_id) VALUES (901, 'seri', 'Seri', 901)`);
    await db.execute(sql`INSERT INTO volumes (id, series_id, number, slug, cover_url, cover_file, search_text) VALUES
      (901, 901, 1, 's-1', ${KS}, '901-aaaaaaaa.webp', 's'), (902, 901, 2, 's-2', ${GS}, '902-aaaaaaaa.webp', 's'),
      (903, 901, 3, 's-3', ${DR}, '903-aaaaaaaa.webp', 's'), (904, 901, 4, 's-4', ${KS}, NULL, 's')`);
    await db.execute(sql`INSERT INTO listings (store_id, volume_id, external_id, url, raw_title, price, match_status, cover_url) VALUES
      (901, 901, 'a', 'x', 'S 1', 100, 'auto', ${KS}), (901, 904, 'b', 'x', 'S 4', 100, 'auto', ${KS}), (901, 904, 'c', 'x', 'S 4', 100, 'auto', ${DR})`);
    writeFileSync(path.join(dir, "901-aaaaaaaa.webp"), await image(110));
    writeFileSync(path.join(dir, "902-aaaaaaaa.webp"), await image(190));
    writeFileSync(path.join(dir, "903-aaaaaaaa.webp"), await image(400));
  });
  afterAll(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it("küçük önizleme adresi büyük sürüme çevrilir", () => {
    expect(largeCoverUrl(GS)).toBe("https://www.gerekliseyler.com.tr/p/naruto-51-kapak.jpg?revision=1");
    expect(largeCoverUrl("https://cdn.ravzakitap.com/bleach-49-63-K.jpg")).toBe("https://cdn.ravzakitap.com/bleach-49-63-B.jpg");
    expect(largeCoverUrl(DR)).toBe(DR);
  });
  it("300 pikselden dar kapak reddedilir", async () => {
    expect(await encodeCover(await image(299))).toBeNull();
    expect(await encodeCover(await image(300))).not.toBeNull();
    expect((await sharp((await encodeCover(await image(900)))!).metadata()).width).toBe(480);
  });
  it("eldeki küçük kapaklar bırakılır, yeterli olan kalır", async () => {
    expect(await dropSmallCovers()).toBe(2);
    expect(await vol(901)).toEqual({ f: null, url: null, rejected: [KS] });
    expect(await vol(902)).toEqual({ f: null, url: GS, rejected: [] });
    expect((await vol(903)).f).toBe("903-aaaaaaaa.webp");
    expect(await dropSmallCovers()).toBe(0);
  });
  it("dar çıkan kapak elenir, aynı turda diğer mağazanınki alınır", async () => {
    const asked: string[] = [];
    const small = await image(110), big = await image(500);
    // Ağ yerine global fetch taklit edilir.
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(url);
      const res = url.endsWith("/robots.txt") ? new Response("", { status: 404 })
        : new Response(new Uint8Array(url === KS ? small : big), { headers: { "content-type": "image/webp" } });
      Object.defineProperty(res, "url", { value: url });
      return res;
    });
    await downloadCovers(10);
    vi.unstubAllGlobals();
    const v = await vol(904);
    expect(v.f).toMatch(/^904-/);
    expect(v).toMatchObject({ url: DR, rejected: [KS] });
    expect((await vol(902)).f).toMatch(/^902-/);
    expect(asked).toContain(largeCoverUrl(GS));
    expect(asked).not.toContain(GS);
  }, 20_000);
});
