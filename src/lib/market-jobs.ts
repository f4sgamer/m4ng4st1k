/**
 * İkinci el pazarı zamanlanmış işleri: süresi dolan teklif/ilan/siparişleri kapatır, Pro aboneliklerini yeniler.
 * Durum veritabanında tutulduğu için iş idempotenttir; süreç yeniden başlasa da kaldığı yerden devam eder.
 */
import { sql } from "drizzle-orm";
import { getDb, rows, rowsOn } from "@/db/client";
import { notifyUser } from "./market-notify";
import { closeOrder } from "./market-orders";
import { autoRenewPro } from "./market-revenue";
import { MARKET_LIMITS } from "./market-shared";

export type SweepResult = { offersExpired: number; listingsExpired: number; ordersCancelled: number; ordersCompleted: number; proRenewed: number };

export async function runMarketSweep(): Promise<SweepResult> {
  const offers = await rows<{ id: number; buyerId: string; title: string; status: string }>(sql`
    UPDATE market_offers o SET status = 'expired', updated_at = now()
    FROM market_listings l
    WHERE l.id = o.listing_id AND o.status IN ('pending','countered','accepted') AND o.expires_at IS NOT NULL AND o.expires_at < now()
    RETURNING o.id, o.buyer_id AS "buyerId", l.title, 'x' AS status`);
  for (const o of offers.slice(0, 200)) {
    await notifyUser(o.buyerId, `“${o.title}” için teklifinin süresi doldu.`, "/ikinci-el/panel?sekme=teklifler", false);
  }

  const listings = await rows<{ id: number; sellerId: string; title: string }>(sql`
    UPDATE market_listings SET status = 'expired', updated_at = now()
    WHERE status = 'active' AND expires_at IS NOT NULL AND expires_at < now()
    RETURNING id, seller_id AS "sellerId", title`);
  for (const l of listings) {
    await notifyUser(l.sellerId, `“${l.title}” ilanının ${MARKET_LIMITS.listingDays} günlük yayın süresi doldu. Panelden tek tıkla ücretsiz yeniden yayınlayabilirsin.`, "/ikinci-el/panel");
  }

  const db = await getDb();
  let cancelled = 0;
  let completed = 0;
  const late = await rows<{ id: number }>(sql`
    SELECT id FROM market_orders
    WHERE status = 'awaiting_shipment' AND (
      (delivery_method = 'kargo' AND created_at < now() - make_interval(days => ${MARKET_LIMITS.shipDeadlineDays}))
      OR (delivery_method = 'elden' AND created_at < now() - make_interval(days => ${MARKET_LIMITS.handoverDeadlineDays})))
    LIMIT 200`);
  for (const { id } of late) {
    const o = await db.transaction(async (tx) => {
      const [o] = await rowsOn<{ id: number; orderCode: string; listingId: number; bundle: number[]; buyerId: string; sellerId: string; status: string; deliveryMethod: string; title: string }>(tx, sql`
        SELECT o.id, o.order_code AS "orderCode", o.listing_id AS "listingId", o.bundle_listing_ids AS bundle, o.buyer_id AS "buyerId",
          o.seller_id AS "sellerId", o.status, o.delivery_method AS "deliveryMethod", l.title
        FROM market_orders o JOIN market_listings l ON l.id = o.listing_id WHERE o.id = ${id} AND o.status = 'awaiting_shipment' FOR UPDATE OF o`);
      if (!o) return null;
      await closeOrder(tx, o, "cancelled", o.deliveryMethod === "elden" ? "Elden teslim süresi doldu (otomatik iptal)." : "Satıcı süresinde kargolamadı (otomatik iptal).");
      return o;
    });
    if (!o) continue;
    cancelled++;
    await notifyUser(o.buyerId, `“${o.title}” siparişin (${o.orderCode}) ${o.deliveryMethod === "elden" ? "teslim süresi dolduğu" : "satıcı süresinde kargolamadığı"} için otomatik iptal edildi. Ödediğin tutarın tamamı iade edilir.`, "/ikinci-el/panel?sekme=alislar");
    await notifyUser(o.sellerId, `“${o.title}” siparişi (${o.orderCode}) süresinde ${o.deliveryMethod === "elden" ? "teslim edilmediği" : "kargolanmadığı"} için otomatik iptal edildi; ilan yeniden yayında.`, "/ikinci-el/panel?sekme=satislar");
  }

  const due = await rows<{ id: number }>(sql`
    SELECT id FROM market_orders WHERE status = 'shipped' AND shipped_at < now() - make_interval(days => ${MARKET_LIMITS.autoCompleteDays}) LIMIT 200`);
  for (const { id } of due) {
    const o = await db.transaction(async (tx) => {
      const [o] = await rowsOn<{ id: number; orderCode: string; listingId: number; bundle: number[]; buyerId: string; sellerId: string; status: string; deliveryMethod: string; title: string }>(tx, sql`
        SELECT o.id, o.order_code AS "orderCode", o.listing_id AS "listingId", o.bundle_listing_ids AS bundle, o.buyer_id AS "buyerId",
          o.seller_id AS "sellerId", o.status, o.delivery_method AS "deliveryMethod", l.title
        FROM market_orders o JOIN market_listings l ON l.id = o.listing_id WHERE o.id = ${id} AND o.status = 'shipped' FOR UPDATE OF o`);
      if (!o) return null;
      await closeOrder(tx, o, "completed", `Kargodan ${MARKET_LIMITS.autoCompleteDays} gün sonra sorun bildirilmediği için otomatik onaylandı.`);
      return o;
    });
    if (!o) continue;
    completed++;
    await notifyUser(o.sellerId, `“${o.title}” siparişi (${o.orderCode}) otomatik onaylandı; satış tamamlandı.`, "/ikinci-el/panel?sekme=satislar", false);
    await notifyUser(o.buyerId, `“${o.title}” siparişin otomatik olarak teslim alındı sayıldı. Satıcıyı değerlendirmeyi unutma!`, "/ikinci-el/panel?sekme=alislar", false);
  }

  const proRenewed = await autoRenewPro();
  return { offersExpired: offers.length, listingsExpired: listings.length, ordersCancelled: cancelled, ordersCompleted: completed, proRenewed };
}

const g = globalThis as unknown as { __mangastikMarketTimer?: ReturnType<typeof setTimeout>; __mangastikMarketStarted?: boolean };
const EVERY_MS = 10 * 60_000;

function schedule(ms: number) {
  if (g.__mangastikMarketTimer) clearTimeout(g.__mangastikMarketTimer);
  const t = setTimeout(async () => {
    try {
      const r = await runMarketSweep();
      const n = r.offersExpired + r.listingsExpired + r.ordersCancelled + r.ordersCompleted + r.proRenewed;
      if (n) console.log("[Pazar zamanlayıcı]", JSON.stringify(r));
    } catch (e) {
      console.error("[Pazar zamanlayıcı] hata:", e instanceof Error ? e.message : e);
    } finally {
      schedule(EVERY_MS);
    }
  }, ms);
  if (typeof t.unref === "function") t.unref();
  g.__mangastikMarketTimer = t;
}

/** Sunucu açılışında bir kez başlatılır (instrumentation). */
export function startMarketScheduler() {
  if (g.__mangastikMarketStarted) return;
  if (process.env.VITEST || process.env.NEXT_PHASE === "phase-production-build") return;
  g.__mangastikMarketStarted = true;
  schedule(60_000);
}
