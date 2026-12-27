import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb, rows } from "@/db/client";
import * as s from "@/db/schema";
import { COVER_DIR } from "./covers";
import { deleteUserData } from "./account";
import { bulkReprice, updateSellerListing } from "./market";
import { createMarketOffer, createMarketOrder } from "./market-orders";
import { cleanMarketPhotos } from "./market-photos";
import { bundleShipping, MARKET_LIMITS } from "./market-shared";
import { redeemBalanceCoupon, subscribePro } from "./market-revenue";
import { applyOp } from "./mine";
import { getPublicBookNote } from "./notes";
import { readUpload } from "./chat-media";
import { queueWishlistDrops } from "./wishlist-mail";

const IMG_DIR = path.join(COVER_DIR, "sohbet");
const db = drizzle(new PGlite(), { schema: s });
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const [SELLER, BUYER, NEW, OTHER] = [1, 2, 3, 4].map(id);
const used = async (code: string) => (await rows<{ n: number }>(sql`SELECT used_count AS n FROM market_coupons WHERE code = ${code}`))[0].n;
const listing = (n: number, seller: string, extra = sql`'{}'::text[]`) => db.execute(sql`
  INSERT INTO market_listings (id, slug, seller_id, title, description, price, city, search_text, photos)
  VALUES (${n}, ${`ilan-${n}`}, ${seller}, ${`İlan ${n}`}, 'açıklama', 10000, 'Ankara', 'ilan', ${extra})`);
const ADDR = "Örnek Mah. Deneme Sok. No 1 Ankara";

beforeAll(async () => {
  await migrate(db, { migrationsFolder: path.resolve("drizzle") });
  (globalThis as { __mfDb?: unknown }).__mfDb = Promise.resolve({ db });
  await db.execute(sql`INSERT INTO users (id, email, email_verified_at, created_at) VALUES
    (${SELLER}, 'satici@x', now(), now() - interval '90 days'), (${BUYER}, 'alici@x', now(), now() - interval '90 days'),
    (${NEW}, 'yeni@x', now(), now()), (${OTHER}, 'diger@x', NULL, now() - interval '90 days')`);
  await db.execute(sql`INSERT INTO market_coupons (code, kind, value, max_uses, first_order_only) VALUES
    ('GUVENCE', 'guvence', 50, 5, false), ('ILK', 'guvence', 50, 5, true), ('BAKIYE', 'bakiye', 1000, 5, false)`);
}, 30_000);

describe("pazaryeri", () => {
  it("geçersiz denemeler kupon hakkını tüketmez, geçerli kullanım bir kez düşer", async () => {
    await listing(1, SELLER); await listing(2, SELLER);
    expect((await redeemBalanceCoupon(BUYER, "GUVENCE")).ok).toBe(false);
    expect(await used("GUVENCE")).toBe(0);
    expect((await redeemBalanceCoupon(BUYER, "bakiye")).ok).toBe(true);
    expect((await redeemBalanceCoupon(BUYER, "BAKIYE")).ok).toBe(false);
    expect(await used("BAKIYE")).toBe(1);

    expect((await createMarketOrder(BUYER, { listingId: 1, deliveryMethod: "kargo", shippingAddress: ADDR, couponCode: "GUVENCE" })).ok).toBe(true);
    expect(await used("GUVENCE")).toBe(1);
    for (const couponCode of ["ILK", "GUVENCE"]) {
      expect((await createMarketOrder(BUYER, { listingId: 2, deliveryMethod: "kargo", shippingAddress: ADDR, couponCode })).ok).toBe(false);
    }
    expect([await used("ILK"), await used("GUVENCE")]).toEqual([0, 1]);
    expect(await rows(sql`SELECT status FROM market_listings WHERE id = 2`)).toEqual([{ status: "active" }]);
  });

  it("yeni satıcı fiyat sınırını sonradan düzenleyerek aşamaz; toplu zam üst sınırda durur", async () => {
    await listing(3, NEW);
    const max = MARKET_LIMITS.newSellerMaxPriceKurus / 100;
    expect((await updateSellerListing(NEW, 3, "price", { priceTl: max + 1 })).ok).toBe(false);
    expect((await updateSellerListing(NEW, 3, "price", { priceTl: max })).ok).toBe(true);
    await db.execute(sql`INSERT INTO market_sellers (user_id, pro_until) VALUES (${SELLER}, now() + interval '1 day') ON CONFLICT (user_id) DO UPDATE SET pro_until = excluded.pro_until`);
    await db.execute(sql`UPDATE market_listings SET price = 4900000 WHERE id = 2`);
    expect((await bulkReprice(SELLER, 50)).ok).toBe(true);
    expect(await rows(sql`SELECT price FROM market_listings WHERE id = 2`)).toEqual([{ price: 5_000_000 }]);
  });

  it("üst üste gelen otomatik yenileme iki kez tahsil etmez", async () => {
    await db.execute(sql`INSERT INTO market_wallets (user_id, balance) VALUES (${SELLER}, 10000000) ON CONFLICT (user_id) DO UPDATE SET balance = 10000000`);
    await db.execute(sql`UPDATE market_sellers SET pro_auto_renew = true, pro_until = now() + interval '1 hour' WHERE user_id = ${SELLER}`);
    await subscribePro(SELLER, "aylik", true);
    const after = await rows(sql`SELECT balance FROM market_wallets WHERE user_id = ${SELLER}`);
    await subscribePro(SELLER, "aylik", true);
    expect(after).not.toEqual([{ balance: 10_000_000 }]);
    expect(await rows(sql`SELECT balance FROM market_wallets WHERE user_id = ${SELLER}`)).toEqual(after);
  });

  it("ücretsiz kargolu ilan ana ilan yapılarak diğerlerinin kargosu düşürülemez", () => {
    const free = { volumeCount: 1, shippingPayer: "satici" as const }, set = { volumeCount: 10, shippingPayer: "alici" as const };
    expect(bundleShipping([free, set])).toEqual({ volumes: 10, payer: "alici" });
    expect(bundleShipping([free, free])).toEqual({ volumes: 2, payer: "satici" });
  });

  it("incelemeye alınmış ilana teklif verilemez", async () => {
    await db.execute(sql`UPDATE market_listings SET flagged = true, price = 10000 WHERE id = 2`);
    expect((await createMarketOffer(BUYER, { listingId: 2, offerPriceTl: 80 })).ok).toBe(false);
  });

  it("kullanılmayan eski fotoğraf silinir; ilandaki ve yeni yüklenen kalır", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "ilan-"));
    const f = (c: string) => `ilan-${c.repeat(20)}.webp`;
    await listing(4, OTHER, sql`ARRAY[${`/api/pazar/foto/${f("a")}`}]::text[]`);
    for (const n of [f("a"), f("b"), f("c"), "baska.webp"]) await writeFile(path.join(dir, n), "x");
    const old = new Date(Date.now() - 30 * 86_400_000);
    for (const n of [f("a"), f("b"), "baska.webp"]) await utimes(path.join(dir, n), old, old);
    expect(await cleanMarketPhotos(dir)).toBe(1);
    expect((await readdir(dir)).sort()).toEqual(["baska.webp", f("a"), f("c")]);
    await rm(dir, { recursive: true });
  });

  it("açık siparişi olan hesap silinmez; sipariş kapanınca satıcı da silinebilir", async () => {
    expect(await deleteUserData(SELLER, "satici@x")).toMatch(/Açık/);
    expect(await deleteUserData(BUYER, "alici@x")).toMatch(/Açık/);
    expect(await rows(sql`SELECT 1 AS x FROM users WHERE id IN (${SELLER}, ${BUYER})`)).toHaveLength(2);
    await db.execute(sql`UPDATE market_orders SET status = 'completed'`);
    expect(await deleteUserData(SELLER, "satici@x")).toBeNull();
    expect(await rows(sql`SELECT 1 AS x FROM users WHERE id = ${SELLER}`)).toHaveLength(0);
    expect(await rows(sql`SELECT 1 AS x FROM market_listings WHERE seller_id = ${SELLER}`)).toHaveLength(0);
  });
});

describe("istek listesi indirim e-postası", () => {
  const price = async (p: number) => {
    await db.execute(sql`UPDATE listings SET price = ${p} WHERE id = 901`);
    await db.execute(sql`INSERT INTO price_history (listing_id, price, in_stock) VALUES (901, ${p}, true)`);
  };
  const mails = () => rows<{ recipient: string; subject: string; body: string }>(sql`SELECT recipient, subject, body FROM mail_outbox ORDER BY id`);

  it("yalnızca yeni gerçek düşüşte, isteyen ve doğrulanmış okura bir kez gider", async () => {
    await db.execute(sql`INSERT INTO publishers (id, slug, name, allowed) VALUES (901, 'yayin', 'Yayın', true)`);
    await db.execute(sql`INSERT INTO stores (id, slug, name, homepage, adapter_key, source_type, active) VALUES (901, 'm', 'Mağaza', 'x', 'm', 'scrape', true)`);
    await db.execute(sql`INSERT INTO series (id, slug, title, publisher_id) VALUES (901, 'ana', 'Ana', 901)`);
    await db.execute(sql`INSERT INTO volumes (id, series_id, number, slug, search_text) VALUES (901, 901, 1, 'ana-cilt-1', 'ana')`);
    await db.execute(sql`INSERT INTO listings (id, store_id, volume_id, external_id, url, raw_title, price, in_stock, match_status) VALUES (901, 901, 901, 'a', 'x', 'Ana 1', 20000, true, 'auto')`);
    await db.execute(sql`INSERT INTO price_history (listing_id, price, in_stock, recorded_at) VALUES (901, 20000, true, now() - interval '20 days')`);
    await db.execute(sql`INSERT INTO wishlist_items (user_id, volume_id) VALUES (${BUYER}, 901), (${NEW}, 901), (${OTHER}, 901)`);
    await db.execute(sql`UPDATE users SET wishlist_digest = false WHERE id = ${NEW}`);
    await (await getDb()).delete(s.mailOutbox);

    await price(15000);
    expect(await queueWishlistDrops()).toBe(0); // zaten indirimdeydi: yalnızca kaydedilir
    await price(14800);
    expect(await queueWishlistDrops()).toBe(0); // %5'ten az
    await price(12000);
    expect(await queueWishlistDrops()).toBe(1);
    expect(await queueWishlistDrops()).toBe(0);
    const m = await mails();
    expect(m).toHaveLength(1);
    expect(m[0].recipient).toBe("alici@x");
    expect(m[0].body).toContain("%40 indirim");
    expect(m[0].body).toContain("/hesap");

    await price(10000);
    expect(await queueWishlistDrops()).toBe(0); // bekleme süresi
    await db.execute(sql`UPDATE wishlist_items SET notified_at = now() - interval '8 days' WHERE notified_at IS NOT NULL`);
    expect(await queueWishlistDrops()).toBe(1); // süren indirim kaybolmaz
  });
});

describe("kişisel veriler", () => {
  it("raftan kaldırılan serinin notu herkese açık okunmaz; ödenen tutar yalnızca raftaki cilde yazılır", async () => {
    await db.execute(sql`UPDATE users SET handle = 'okur', shelf_public = true WHERE id = ${BUYER}`);
    await db.execute(sql`INSERT INTO book_notes (user_id, series_id, rating, items) VALUES (${BUYER}, 901, 4, '[]')`);
    expect(await getPublicBookNote("okur", 901)).toBeNull();
    expect(await applyOp(BUYER, { op: "paid", volumeId: 901, price: 24990 })).toMatch(/rafına/);
    expect(await applyOp(BUYER, { op: "own", volumeId: 901, on: true })).toBeNull();
    expect(await applyOp(BUYER, { op: "paid", volumeId: 901, price: 24990 })).toBeNull();
    expect(await rows(sql`SELECT paid_price AS p FROM collection_items WHERE user_id = ${BUYER}`)).toEqual([{ p: 24990 }]);
    expect((await getPublicBookNote("okur", 901))?.rating).toBe(4);
  });

  it("gizlenen başlıktaki görsel yöneticiden başkasına sunulmaz", async () => {
    const name = `s-${"a".repeat(24)}.webp`;
    await db.execute(sql`INSERT INTO threads (id, series_id, kind, title, hidden) VALUES (901, 901, 'discussion', 'Gizli', true)`);
    await db.execute(sql`INSERT INTO posts (id, thread_id, user_id, body) VALUES (901, 901, ${BUYER}, 'x')`);
    await db.execute(sql`INSERT INTO chat_uploads (name, user_id, post_id, width, height) VALUES (${name}, ${BUYER}, 901, 1, 1)`);
    await mkdir(IMG_DIR, { recursive: true });
    await writeFile(path.join(IMG_DIR, name), "x");
    try {
      expect(await readUpload(name, null)).toBeNull();
      expect(await readUpload(name, { id: BUYER, role: "user" })).toBeNull();
      expect(await readUpload(name, { id: OTHER, role: "admin" })).not.toBeNull();
    } finally { await rm(path.join(IMG_DIR, name)); }
  });
});
