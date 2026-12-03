import { eq, sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import * as s from "@/db/schema";
import { PoliteClient } from "./http";
import { ADAPTERS } from "./registry";

export type LivePrice = { price: number; inStock: boolean };

/** Ürün sayfasındaki schema.org teklifini okur. */
export function parseLive(html: string): LivePrice | null {
  for (const m of html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    const i = m[1].search(/"offers"\s*:\s*[{[]/);
    if (i < 0) continue;
    const part = m[1].slice(i, i + 2000);
    const price = part.match(/"price"\s*:\s*"?(\d+(?:\.\d+)?)"?/);
    const stock = part.match(/"availability"\s*:\s*"[^"]*?(InStock|LimitedAvailability|PreOrder|OutOfStock|SoldOut|Discontinued)"/);
    if (!price || !stock) continue;
    const n = Math.round(Number(price[1]) * 100);
    if (n > 0) return { price: n, inStock: stock[1] === "InStock" || stock[1] === "LimitedAvailability" };
  }
  return null;
}

const TTL_MIN = 20;
const MAX_QUEUE = 3;
type Slot = { http: PoliteClient; queue: number; tail: Promise<unknown>; blockedUntil: number };
// Geliştirme modunda modül yenilense de istek aralığı korunur.
const slots = ((globalThis as { __live?: Map<string, Slot> }).__live ??= new Map<string, Slot>());

/** Gerekli Şeyler robots.txt'de 30 sn istiyor ve ürün sayfasında indirimsiz fiyat veriyor: yalnızca düzenli taramada güncellenir. */
const SKIP = new Set(["gerekli-seyler"]);

type Job = { id: number; url: string; price: number; inStock: boolean; listPrice: number | null; key: string };

async function refresh(slot: Slot, j: Job): Promise<boolean> {
  let live: LivePrice | null;
  try {
    live = parseLive(await slot.http.get(j.url));
  } catch (e) {
    if ((e as Error).constructor.name === "BlockedError" && /reddetti|robots/.test(String(e))) slot.blockedUntil = Date.now() + 60 * 60_000;
    return false;
  }
  if (!live || live.price > j.price * 3 || live.price < j.price * 0.3) return false;
  const db = await getDb();
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.update(s.listings).set({
      price: live.price, inStock: live.inStock, lastSeenAt: now, listPrice: j.listPrice !== null && j.listPrice >= live.price ? j.listPrice : null,
    }).where(eq(s.listings.id, j.id));
    if (live.price !== j.price || live.inStock !== j.inStock)
      await tx.insert(s.priceHistory).values({ listingId: j.id, price: live.price, inStock: live.inStock, recordedAt: now });
  });
  return true;
}

/** Bir cildin bayat fiyatlarını mağazalardan tazeler. Mağaza başına istek aralığı ve kuyruk sınırı vardır. */
export async function refreshVolume(volumeId: number): Promise<number> {
  const adapters = new Map(ADAPTERS.map((a) => [a.key, a]));
  const jobs = await rows<Job>(sql`
    SELECT l.id, l.url, l.price, l.in_stock AS "inStock", l.list_price AS "listPrice", st.adapter_key AS key
    FROM listings l JOIN stores st ON st.id = l.store_id
    WHERE l.volume_id = ${volumeId} AND st.active AND l.match_status IN ('auto','approved') AND l.last_seen_at < now() - ${`${TTL_MIN} minutes`}::interval`);
  const work = jobs.flatMap((j) => {
    const a = adapters.get(j.key);
    if (!a || SKIP.has(j.key) || URL.parse(j.url)?.origin !== a.origin) return [];
    let slot = slots.get(a.key);
    if (!slot) slots.set(a.key, (slot = { http: new PoliteClient(a.origin, 5000), queue: 0, tail: Promise.resolve(), blockedUntil: 0 }));
    const sl = slot;
    if (sl.queue >= MAX_QUEUE || sl.blockedUntil > Date.now()) return [];
    sl.queue++;
    const run = sl.tail.then(() => refresh(sl, j)).catch(() => false).finally(() => { sl.queue--; });
    sl.tail = run;
    return [run];
  });
  if (!work.length) return 0;
  const timeout = new Promise<boolean[]>((r) => setTimeout(() => r([]), 12_000));
  return (await Promise.race([Promise.all(work), timeout])).filter(Boolean).length;
}
