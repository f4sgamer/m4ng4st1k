/**
 * Teklif (fiyat, karşı teklif, takas, satıcı özel teklifi), sipariş (paket sipariş, kupon), kargo,
 * teslim onayı, anlaşmazlık ve değerlendirme akışları. Çok adımlı her işlem tek veritabanı işleminde (transaction)
 * ve satır kilidiyle yapılır; böylece çift satış ve yarım kalan durum oluşmaz.
 */
import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb, rows, rowsOn } from "@/db/client";
import { notifyMany, notifyUser } from "./market-notify";
import { consumeOrderCoupon, isProSeller } from "./market-revenue";
import {
  DISPUTE_REASONS,
  MARKET_LIMITS,
  bundleDiscountKurus,
  bundleShipping,
  calculateMangastikFees,
  couponDiscountKurus,
  type DisputeReason,
} from "./market-shared";
import { isValidPhoto } from "./market";
import { formatPrice } from "./text";

type Res<T = object> = ({ ok: true } & T) | { ok: false; error: string };
type Exec = Parameters<typeof rowsOn>[0];

const name = (alias: string) => sql.raw(`coalesce(nullif(ms_${alias}.shop_name, ''), '@' || ${alias}.handle, 'Üye #' || left(${alias}.id::text, 6))`);

async function systemMessage(tx: Exec, listingId: number, buyerId: string, sellerId: string, body: string) {
  const [t] = await rowsOn<{ id: number }>(tx, sql`
    INSERT INTO market_threads (listing_id, buyer_id, seller_id, buyer_unread, seller_unread, last_message_at)
    VALUES (${listingId}, ${buyerId}, ${sellerId}, 1, 1, now())
    ON CONFLICT (listing_id, buyer_id) DO UPDATE SET buyer_unread = market_threads.buyer_unread + 1,
      seller_unread = market_threads.seller_unread + 1, last_message_at = now()
    RETURNING id`);
  await rowsOn(tx, sql`INSERT INTO market_messages (thread_id, sender_id, body) VALUES (${t.id}, NULL, ${body}) RETURNING id`);
  return t.id;
}

/* ================= TEKLİFLER ================= */

export async function createMarketOffer(
  buyerId: string,
  input: { listingId: number; kind?: "fiyat" | "takas"; offerPriceTl?: number; message?: string; swapListingId?: number | null; swapText?: string },
): Promise<Res> {
  const kind = input.kind === "takas" ? "takas" : "fiyat";
  const [l] = await rows<{ id: number; sellerId: string; price: number; status: string; flagged: boolean; title: string; slug: string; swapOk: boolean; vacation: boolean }>(sql`
    SELECT m.id, m.seller_id AS "sellerId", m.price, m.status, m.flagged, m.title, m.slug, m.swap_ok AS "swapOk",
      coalesce(ms.vacation_until > now(), false) AS vacation
    FROM market_listings m LEFT JOIN market_sellers ms ON ms.user_id = m.seller_id WHERE m.id = ${input.listingId}`);
  if (!l || l.status !== "active" || l.flagged) return { ok: false, error: "Bu ilan artık aktif değil." };
  if (l.sellerId === buyerId) return { ok: false, error: "Kendi ilanına teklif veremezsin." };
  if (l.vacation) return { ok: false, error: "Satıcı şu an tatil modunda; döndüğünde tekrar dene." };
  const [dup] = await rows<{ n: number }>(sql`
    SELECT count(*)::int AS n FROM market_offers WHERE listing_id = ${l.id} AND buyer_id = ${buyerId} AND status IN ('pending','countered')`);
  if (dup?.n) return { ok: false, error: "Bu ilana zaten bekleyen bir teklifin var. Panelden takip edebilirsin." };

  const message = input.message?.trim().slice(0, 300) || null;
  let offerPrice: number;
  let swapListingId: number | null = null;
  let swapText: string | null = null;
  if (kind === "takas") {
    if (!l.swapOk) return { ok: false, error: "Satıcı bu ilanda takas kabul etmiyor." };
    offerPrice = Math.max(0, Math.round(Number(input.offerPriceTl || 0) * 100));
    if (!Number.isFinite(offerPrice)) return { ok: false, error: "Geçersiz tutar." };
    if (offerPrice >= l.price) return { ok: false, error: "Takas için eklenecek fark, ilan fiyatından düşük olmalı." };
    if (input.swapListingId) {
      const [own] = await rows<{ id: number }>(sql`SELECT id FROM market_listings WHERE id = ${input.swapListingId} AND seller_id = ${buyerId} AND status = 'active'`);
      if (!own) return { ok: false, error: "Takas için önerdiğin ilan sana ait ve yayında olmalı." };
      swapListingId = own.id;
    }
    swapText = input.swapText?.trim().slice(0, 300) || null;
    if (!swapListingId && !swapText) return { ok: false, error: "Takasta karşılığında ne vereceğini yaz veya bir ilanını seç." };
  } else {
    offerPrice = Math.round(Number(input.offerPriceTl) * 100);
    const minAllowed = Math.max(1500, Math.round(l.price * 0.45));
    if (!Number.isFinite(offerPrice) || offerPrice < minAllowed || offerPrice >= l.price) {
      return { ok: false, error: `Teklif ${formatPrice(minAllowed)} ile ilan fiyatı arasında olmalı.` };
    }
  }
  await rows(sql`
    INSERT INTO market_offers (listing_id, buyer_id, offer_price, message, status, kind, swap_listing_id, swap_text, expires_at)
    VALUES (${l.id}, ${buyerId}, ${offerPrice}, ${message}, 'pending', ${kind}, ${swapListingId}, ${swapText},
      now() + make_interval(hours => ${MARKET_LIMITS.offerPendingHours}))
    RETURNING id`);
  await notifyUser(
    l.sellerId,
    kind === "takas"
      ? `“${l.title}” ilanına takas teklifi geldi${offerPrice ? ` (+${formatPrice(offerPrice)} fark)` : ""}.`
      : `“${l.title}” ilanına ${formatPrice(offerPrice)} teklif geldi.`,
    "/ikinci-el/panel?sekme=teklifler",
  );
  return { ok: true };
}

export type OfferDecision = "accepted" | "rejected" | "cancelled" | "counter" | "accept_counter" | "reject_counter";

export async function respondMarketOffer(userId: string, offerId: number, decision: OfferDecision, opts: { reply?: string; counterTl?: number } = {}): Promise<Res> {
  const db = await getDb();
  const result = await db.transaction(async (tx): Promise<Res<{ notify?: [string, string]; thread?: boolean; listingId?: number; buyerId?: string; sellerId?: string }>> => {
    const [o] = await rowsOn<{
      id: number; buyerId: string; sellerId: string; status: string; kind: string; offerPrice: number; counterPrice: number | null;
      listingId: number; listingPrice: number; listingStatus: string; title: string; swapText: string | null; swapTitle: string | null;
    }>(tx, sql`
      SELECT o.id, o.buyer_id AS "buyerId", l.seller_id AS "sellerId", o.status, o.kind, o.offer_price AS "offerPrice",
        o.counter_price AS "counterPrice", l.id AS "listingId", l.price AS "listingPrice", l.status AS "listingStatus", l.title,
        o.swap_text AS "swapText", sl.title AS "swapTitle"
      FROM market_offers o JOIN market_listings l ON l.id = o.listing_id
      LEFT JOIN market_listings sl ON sl.id = o.swap_listing_id
      WHERE o.id = ${offerId} FOR UPDATE OF o`);
    if (!o) return { ok: false, error: "Teklif bulunamadı." };
    const isSeller = o.sellerId === userId;
    const isBuyer = o.buyerId === userId;
    const reply = opts.reply?.trim().slice(0, 240) || null;
    const set = async (status: string, extra = sql``) => {
      const expires = status === "accepted"
        ? sql`, expires_at = now() + make_interval(hours => ${MARKET_LIMITS.offerAcceptedHours})`
        : status === "countered" ? sql`, expires_at = now() + make_interval(hours => ${MARKET_LIMITS.offerPendingHours})` : sql``;
      await rowsOn(tx, sql`UPDATE market_offers SET status = ${status}, seller_reply = coalesce(${reply}, seller_reply), updated_at = now() ${expires} ${extra} WHERE id = ${offerId} RETURNING id`);
    };

    if (decision === "cancelled") {
      if (!isBuyer || !["pending", "countered"].includes(o.status)) return { ok: false, error: "Teklif geri çekilemez." };
      await set("cancelled");
      return { ok: true };
    }
    if (decision === "accept_counter" || decision === "reject_counter") {
      if (!isBuyer || o.status !== "countered" || !o.counterPrice) return { ok: false, error: "Karşı teklif bulunamadı." };
      if (decision === "reject_counter") {
        await set("rejected");
        return { ok: true, notify: [o.sellerId, `“${o.title}” için karşı teklifin reddedildi.`] };
      }
      if (o.listingStatus !== "active") return { ok: false, error: "İlan artık satışta değil." };
      await set("accepted", sql`, offer_price = counter_price`);
      return { ok: true, notify: [o.sellerId, `“${o.title}” için ${formatPrice(o.counterPrice)} karşı teklifin kabul edildi. Alıcının satın alması bekleniyor.`] };
    }

    if (!isSeller || o.status !== "pending") return { ok: false, error: "Bu teklife yanıt verilemez." };
    if (decision === "rejected") {
      await set("rejected");
      return { ok: true, notify: [o.buyerId, `“${o.title}” için teklifin reddedildi${reply ? `: ${reply}` : "."}`] };
    }
    if (decision === "counter") {
      if (o.kind !== "fiyat") return { ok: false, error: "Takas teklifine karşı teklif verilemez; mesajlaşarak anlaşabilirsin." };
      const counter = Math.round(Number(opts.counterTl) * 100);
      if (!Number.isFinite(counter) || counter <= o.offerPrice || counter >= o.listingPrice) {
        return { ok: false, error: `Karşı teklif ${formatPrice(o.offerPrice)} ile ${formatPrice(o.listingPrice)} arasında olmalı.` };
      }
      await set("countered", sql`, counter_price = ${counter}`);
      return { ok: true, notify: [o.buyerId, `“${o.title}” için satıcı ${formatPrice(counter)} karşı teklif verdi.`] };
    }
    // accepted
    if (o.listingStatus !== "active") return { ok: false, error: "İlan artık satışta değil." };
    await set("accepted");
    if (o.kind === "takas") {
      const what = o.swapTitle ?? o.swapText ?? "";
      await systemMessage(tx, o.listingId, o.buyerId, o.sellerId,
        `Takas teklifi kabul edildi: “${o.title}” ↔ ${what}${o.offerPrice ? ` + ${formatPrice(o.offerPrice)} fark` : ""}. Teslimat ayrıntılarını buradan konuşabilirsiniz. Güvenliğiniz için ödemeyi ve iletişimi site dışına taşımayın.`);
    }
    // Kabul edilen teklif dışındaki bekleyenler süresi dolmuş sayılmaz; satıcı birden fazla kabul edebilir, ilk satın alan alır.
    return { ok: true, notify: [o.buyerId, o.kind === "takas"
      ? `“${o.title}” için takas teklifin kabul edildi! Mesajlardan ayrıntıları konuş.`
      : `“${o.title}” için ${formatPrice(o.offerPrice)} teklifin kabul edildi! ${MARKET_LIMITS.offerAcceptedHours} saat içinde bu fiyattan satın alabilirsin.`] };
  });
  if (!result.ok) return result;
  if (result.notify) await notifyUser(result.notify[0], result.notify[1], decision === "accepted" || decision === "counter" ? "/ikinci-el/panel?sekme=teklifler" : "/ikinci-el/panel?sekme=teklifler");
  return { ok: true };
}

/** Pro: ilanı favoriye ekleyen herkese 48 saat geçerli özel fiyat (kabul edilmiş teklif olarak) gönderir. */
export async function sendSpecialOfferToFans(sellerId: string, listingId: number, priceTl: number): Promise<Res<{ sent: number }>> {
  if (!(await isProSeller(sellerId))) return { ok: false, error: "Favorileyenlere özel teklif Pro Dükkan özelliğidir." };
  const [l] = await rows<{ id: number; price: number; status: string; title: string; slug: string }>(sql`
    SELECT id, price, status, title, slug FROM market_listings WHERE id = ${listingId} AND seller_id = ${sellerId}`);
  if (!l || l.status !== "active") return { ok: false, error: "İlan yayında değil." };
  const price = Math.round(Number(priceTl) * 100);
  if (!Number.isFinite(price) || price >= l.price || price < Math.round(l.price * 0.5)) {
    return { ok: false, error: `Özel fiyat, ilan fiyatının altında ve en az ${formatPrice(Math.round(l.price * 0.5))} olmalı.` };
  }
  const fans = await rows<{ userId: string }>(sql`
    INSERT INTO market_offers (listing_id, buyer_id, offer_price, status, kind, message, expires_at)
    SELECT ${l.id}, f.user_id, ${price}, 'accepted', 'ozel', 'Satıcının favorileyenlere özel teklifi', now() + make_interval(hours => ${MARKET_LIMITS.offerAcceptedHours})
    FROM market_favorites f
    WHERE f.listing_id = ${l.id} AND f.user_id <> ${sellerId}
      AND NOT EXISTS (SELECT 1 FROM market_offers o WHERE o.listing_id = ${l.id} AND o.buyer_id = f.user_id AND o.kind = 'ozel' AND o.created_at > now() - interval '7 days')
    RETURNING buyer_id AS "userId"`);
  await notifyMany(fans.map((f) => f.userId), `Favorindeki “${l.title}” için satıcıdan sana özel fiyat: ${formatPrice(price)} (48 saat geçerli).`, `/ikinci-el/${l.slug}`);
  return { ok: true, sent: fans.length };
}

export async function acceptedOfferForBuyer(listingId: number, buyerId: string) {
  const [row] = await rows<{ offerPrice: number; expiresAt: string | null; kind: string }>(sql`
    SELECT offer_price AS "offerPrice", expires_at::text AS "expiresAt", kind FROM market_offers
    WHERE listing_id = ${listingId} AND buyer_id = ${buyerId} AND status = 'accepted' AND kind <> 'takas'
      AND (expires_at IS NULL OR expires_at > now())
    ORDER BY offer_price ASC LIMIT 1`);
  return row ?? null;
}

/* ================= SİPARİŞLER ================= */

export type CreateOrderInput = {
  listingId: number;
  deliveryMethod: "kargo" | "elden";
  shippingAddress?: string;
  buyerNote?: string;
  extraListingIds?: number[];
  couponCode?: string;
};

export async function createMarketOrder(buyerId: string, input: CreateOrderInput): Promise<Res<{ orderCode: string }>> {
  const extras = [...new Set((input.extraListingIds ?? []).filter((n) => Number.isInteger(n) && n > 0 && n !== input.listingId))].slice(0, 20);
  const ids = [input.listingId, ...extras];
  const db = await getDb();
  const out = await db.transaction(async (tx): Promise<Res<{ orderCode: string; sellerId: string; title: string; total: number }>> => {
    // Satır kilidi: aynı ilanı eşzamanlı iki alıcı alamaz.
    const ls = await rowsOn<{
      id: number; sellerId: string; price: number; volumeCount: number; deliveryMode: string; shippingPayer: "alici" | "satici";
      status: string; flagged: boolean; title: string; vacation: boolean; bundleMin: number; bundlePct: number;
    }>(tx, sql`
      SELECT m.id, m.seller_id AS "sellerId", m.price, m.volume_count AS "volumeCount", m.delivery_mode AS "deliveryMode",
        m.shipping_payer AS "shippingPayer", m.status, m.flagged, m.title,
        coalesce(ms.vacation_until > now(), false) AS vacation,
        coalesce(ms.bundle_min, 0)::int AS "bundleMin", coalesce(ms.bundle_pct, 0)::int AS "bundlePct"
      FROM market_listings m LEFT JOIN market_sellers ms ON ms.user_id = m.seller_id
      WHERE m.id IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})
      ORDER BY m.id
      FOR UPDATE OF m`);
    const main = ls.find((l) => l.id === input.listingId);
    if (!main || main.status !== "active" || main.flagged) return { ok: false, error: "İlan artık satışta değil." };
    if (main.sellerId === buyerId) return { ok: false, error: "Kendi ilanını satın alamazsın." };
    if (main.vacation) return { ok: false, error: "Satıcı şu an tatil modunda; döndüğünde tekrar dene." };
    if (ls.length !== ids.length || ls.some((l) => l.sellerId !== main.sellerId || l.status !== "active" || l.flagged)) {
      return { ok: false, error: "Paketteki ilanlardan biri artık satışta değil; sayfayı yenileyip tekrar dene." };
    }
    const method = input.deliveryMethod === "elden" ? "elden" : "kargo";
    for (const l of ls) {
      if (method === "kargo" && l.deliveryMode === "elden") return { ok: false, error: `“${l.title}” yalnızca elden teslim.` };
      if (method === "elden" && l.deliveryMode === "kargo") return { ok: false, error: `“${l.title}” yalnızca kargoyla gönderiliyor.` };
    }
    const addr = input.shippingAddress?.trim().slice(0, 350) || null;
    if (method === "kargo" && (!addr || addr.length < 10)) return { ok: false, error: "Kargo teslimatı için açık teslimat adresi gir." };

    // Kabul edilmiş teklif (yalnızca ana ilan için; süresi dolmamış) kullanılır ve tüketilir.
    const [offer] = await rowsOn<{ id: number; offerPrice: number }>(tx, sql`
      SELECT id, offer_price AS "offerPrice" FROM market_offers
      WHERE listing_id = ${main.id} AND buyer_id = ${buyerId} AND status = 'accepted' AND kind <> 'takas'
        AND (expires_at IS NULL OR expires_at > now())
      ORDER BY offer_price ASC LIMIT 1 FOR UPDATE`);
    const mainPrice = offer?.offerPrice ?? main.price;
    const extraTotal = ls.filter((l) => l.id !== main.id).reduce((a, l) => a + l.price, 0);
    const itemsTotal = mainPrice + extraTotal;
    const bundleDiscount = bundleDiscountKurus(itemsTotal, ls.length, main.bundleMin, main.bundlePct);
    const ship = bundleShipping(ls);
    const fees = calculateMangastikFees(itemsTotal - bundleDiscount, ship.volumes, method, ship.payer);

    let couponDiscount = 0;
    let couponId: number | null = null;
    if (input.couponCode?.trim()) {
      if (method === "elden") return { ok: false, error: "Elden teslimde güvence bedeli zaten 0 TL; kupon gerekmez." };
      const c = await consumeOrderCoupon(tx, buyerId, input.couponCode);
      if (c && "error" in c) return { ok: false, error: c.error };
      if (c) {
        couponId = c.id;
        couponDiscount = couponDiscountKurus(fees.buyerProtectionFee, c.pct);
      }
    }

    await rowsOn(tx, sql`
      UPDATE market_listings SET status = 'reserved', updated_at = now()
      WHERE id IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)}) RETURNING id`);
    if (offer) await rowsOn(tx, sql`UPDATE market_offers SET status = 'used', updated_at = now() WHERE id = ${offer.id} RETURNING id`);
    // Diğer alıcıların bekleyen teklifleri düşer.
    await rowsOn(tx, sql`
      UPDATE market_offers SET status = 'expired', updated_at = now()
      WHERE listing_id IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)}) AND status IN ('pending','countered','accepted') AND id <> ${offer?.id ?? 0}
      RETURNING id`);

    const orderCode = `MNG-${randomBytes(4).toString("hex").toUpperCase()}`;
    const shippingFee = ship.payer === "alici" ? fees.shippingFee : 0;
    const [order] = await rowsOn<{ id: number }>(tx, sql`
      INSERT INTO market_orders (
        order_code, listing_id, buyer_id, seller_id, item_price, buyer_protection_fee, seller_commission, shipping_fee,
        total_paid, delivery_method, status, shipping_address, buyer_note, bundle_listing_ids, bundle_discount, coupon_discount
      ) VALUES (
        ${orderCode}, ${main.id}, ${buyerId}, ${main.sellerId}, ${itemsTotal}, ${fees.buyerProtectionFee}, ${fees.sellerCommission}, ${shippingFee},
        ${fees.buyerTotal - couponDiscount}, ${method}, 'awaiting_shipment', ${addr}, ${input.buyerNote?.trim().slice(0, 300) || null},
        ${extras.length ? sql`ARRAY[${sql.join(extras.map((id) => sql`${id}`), sql`, `)}]::int[]` : sql`'{}'::int[]`},
        ${bundleDiscount}, ${couponDiscount}
      ) RETURNING id`);
    if (couponId) await rowsOn(tx, sql`UPDATE market_coupon_uses SET order_id = ${order.id} WHERE coupon_id = ${couponId} AND user_id = ${buyerId} RETURNING coupon_id`);
    return { ok: true, orderCode, sellerId: main.sellerId, title: main.title + (extras.length ? ` +${extras.length} ilan` : ""), total: fees.buyerTotal - couponDiscount };
  });
  if (!out.ok) return out;
  const deadline = input.deliveryMethod === "elden" ? MARKET_LIMITS.handoverDeadlineDays : MARKET_LIMITS.shipDeadlineDays;
  await notifyUser(out.sellerId,
    `Yeni sipariş (${out.orderCode}): “${out.title}”. ${input.deliveryMethod === "elden" ? `Elden teslimi ${deadline} gün içinde tamamla` : `${deadline} gün içinde kargola ve takip kodunu gir`}; aksi halde sipariş otomatik iptal olur.`,
    "/ikinci-el/panel?sekme=satislar",
    { subject: `Yeni sipariş: ${out.title}`, body: `Tebrikler! “${out.title}” için sipariş aldın (${out.orderCode}).\n\n${input.deliveryMethod === "elden" ? "Alıcıyla mesajlaşarak elden teslimi planla." : `${deadline} gün içinde kargoya ver ve takip numarasını panelden gir.`}` },
  );
  await notifyUser(buyerId, `Siparişin oluşturuldu (${out.orderCode}): ${formatPrice(out.total)}. Satıcı kargoladığında haber vereceğiz.`, "/ikinci-el/panel?sekme=alislar", false);
  return { ok: true, orderCode: out.orderCode };
}

type OrderRow = { id: number; orderCode: string; listingId: number; bundle: number[]; buyerId: string; sellerId: string; status: string; deliveryMethod: string; title: string };

async function lockOrder(tx: Exec, orderId: number): Promise<OrderRow | undefined> {
  const [o] = await rowsOn<OrderRow>(tx, sql`
    SELECT o.id, o.order_code AS "orderCode", o.listing_id AS "listingId", o.bundle_listing_ids AS bundle,
      o.buyer_id AS "buyerId", o.seller_id AS "sellerId", o.status, o.delivery_method AS "deliveryMethod", l.title
    FROM market_orders o JOIN market_listings l ON l.id = o.listing_id
    WHERE o.id = ${orderId} FOR UPDATE OF o`);
  return o;
}
const listingIdsOf = (o: OrderRow) => sql.join([o.listingId, ...(o.bundle ?? [])].map((id) => sql`${id}`), sql`, `);

/** Siparişi kapatır ve ilan(lar)ı satıldı / yeniden yayında yapar. İşlem içinde çağrılır. */
export async function closeOrder(tx: Exec, o: OrderRow, status: "completed" | "cancelled" | "refunded", note: string | null) {
  await rowsOn(tx, sql`
    UPDATE market_orders SET status = ${status}, close_note = coalesce(${note}, close_note), updated_at = now(),
      completed_at = CASE WHEN ${status} = 'completed' THEN now() ELSE completed_at END,
      resolved_at = CASE WHEN status = 'disputed' THEN now() ELSE resolved_at END
    WHERE id = ${o.id} RETURNING id`);
  if (status === "completed") {
    await rowsOn(tx, sql`UPDATE market_listings SET status = 'sold', updated_at = now() WHERE id IN (${listingIdsOf(o)}) RETURNING id`);
  } else {
    await rowsOn(tx, sql`UPDATE market_listings SET status = 'active', updated_at = now() WHERE id IN (${listingIdsOf(o)}) AND status = 'reserved' RETURNING id`);
  }
}

export type OrderAction = "ship" | "complete" | "dispute" | "cancel" | "respond";

export async function updateMarketOrder(
  userId: string,
  orderId: number,
  action: OrderAction,
  opts: { carrier?: string; tracking?: string; reason?: string; details?: string; photos?: string[]; response?: string } = {},
): Promise<Res> {
  const db = await getDb();
  const res = await db.transaction(async (tx): Promise<Res<{ to?: string; text?: string; tab?: string }>> => {
    const o = await lockOrder(tx, orderId);
    if (!o) return { ok: false, error: "Sipariş bulunamadı." };
    if (action === "ship") {
      if (o.sellerId !== userId || o.status !== "awaiting_shipment" || o.deliveryMethod !== "kargo") return { ok: false, error: "Kargo bilgisi girilemez." };
      const tracking = opts.tracking?.trim().replace(/\s+/g, "").slice(0, 40);
      if (!tracking || !/^[A-Za-z0-9-]{6,40}$/.test(tracking)) return { ok: false, error: "Geçerli kargo takip numarası gir (en az 6 karakter, harf/rakam)." };
      await rowsOn(tx, sql`
        UPDATE market_orders SET status = 'shipped', shipping_carrier = ${opts.carrier?.trim().slice(0, 40) || "Anlaşmalı Kargo"},
          tracking_code = ${tracking}, shipped_at = now(), updated_at = now()
        WHERE id = ${o.id} RETURNING id`);
      return { ok: true, to: o.buyerId, text: `Siparişin kargoya verildi (${o.orderCode}): ${opts.carrier ?? ""} ${tracking}. Ürünü teslim alınca onay vermeyi unutma; ${MARKET_LIMITS.autoCompleteDays} gün içinde sorun bildirmezsen otomatik onaylanır.`, tab: "alislar" };
    }
    if (action === "complete") {
      const okState = o.status === "shipped" || (o.status === "awaiting_shipment" && o.deliveryMethod === "elden");
      if (o.buyerId !== userId || !okState) return { ok: false, error: "Teslim onayı verilemez." };
      await closeOrder(tx, o, "completed", "Alıcı teslim aldığını onayladı.");
      return { ok: true, to: o.sellerId, text: `Alıcı “${o.title}” siparişini onayladı (${o.orderCode}). Satış tamamlandı!`, tab: "satislar" };
    }
    if (action === "dispute") {
      if (o.buyerId !== userId || !["awaiting_shipment", "shipped"].includes(o.status)) return { ok: false, error: "İade talebi açılamaz." };
      const reason = (Object.hasOwn(DISPUTE_REASONS, opts.reason ?? "") ? opts.reason : "diger") as DisputeReason;
      const details = opts.details?.trim().slice(0, 1000) || "";
      if (details.length < 15) return { ok: false, error: "Sorunu en az 15 karakterle açıkla (ne geldi, ne eksik, ne hasarlı?)." };
      const photos = (opts.photos ?? []).filter(isValidPhoto).slice(0, 5);
      await rowsOn(tx, sql`
        UPDATE market_orders SET status = 'disputed', dispute_reason = ${reason}, dispute_details = ${details},
          dispute_photos = ${photos.length ? sql`ARRAY[${sql.join(photos.map((p) => sql`${p}`), sql`, `)}]::text[]` : sql`'{}'::text[]`},
          dispute_opened_at = now(), updated_at = now()
        WHERE id = ${o.id} RETURNING id`);
      return { ok: true, to: o.sellerId, text: `“${o.title}” siparişi için alıcı sorun bildirdi (${DISPUTE_REASONS[reason]}). Lütfen panelden yanıtını yaz; Mangastik ekibi inceleyecek.`, tab: "satislar" };
    }
    if (action === "respond") {
      if (o.sellerId !== userId || o.status !== "disputed") return { ok: false, error: "Yanıt verilemez." };
      const response = opts.response?.trim().slice(0, 1000);
      if (!response || response.length < 10) return { ok: false, error: "Yanıtın en az 10 karakter olmalı." };
      await rowsOn(tx, sql`UPDATE market_orders SET seller_response = ${response}, updated_at = now() WHERE id = ${o.id} RETURNING id`);
      return { ok: true, to: o.buyerId, text: `Satıcı “${o.title}” sorun kaydına yanıt verdi. Mangastik ekibi en kısa sürede karar verecek.`, tab: "alislar" };
    }
    if (action === "cancel") {
      if (![o.buyerId, o.sellerId].includes(userId) || o.status !== "awaiting_shipment") {
        return { ok: false, error: "Kargoya verilmiş sipariş iptal edilemez; sorun varsa iade talebi aç." };
      }
      const bySeller = userId === o.sellerId;
      await closeOrder(tx, o, "cancelled", bySeller ? "Satıcı iptal etti." : "Alıcı iptal etti.");
      return { ok: true, to: bySeller ? o.buyerId : o.sellerId, text: `“${o.title}” siparişi (${o.orderCode}) ${bySeller ? "satıcı" : "alıcı"} tarafından iptal edildi.${bySeller ? " Ödediğin tüm tutar (güvence dahil) iade edilir." : " İlan yeniden yayında."}`, tab: bySeller ? "alislar" : "satislar" };
    }
    return { ok: false, error: "Geçersiz işlem." };
  });
  if (!res.ok) return res;
  if (res.to && res.text) await notifyUser(res.to, res.text, `/ikinci-el/panel?sekme=${res.tab ?? ""}`);
  return { ok: true };
}

/** Yönetici kararı: alıcıya %100 iade (güvence dahil) veya satıcı lehine kapatma. */
export async function resolveDispute(orderId: number, decision: "buyer_refund" | "seller_release", note: string): Promise<Res> {
  const db = await getDb();
  const o = await db.transaction(async (tx) => {
    const o = await lockOrder(tx, orderId);
    if (!o || o.status !== "disputed") return null;
    await closeOrder(tx, o, decision === "buyer_refund" ? "refunded" : "completed", note.slice(0, 300) || null);
    await rowsOn(tx, sql`UPDATE market_orders SET resolution = ${decision}, resolved_at = now() WHERE id = ${o.id} RETURNING id`);
    return o;
  });
  if (!o) return { ok: false, error: "İncelemede sipariş bulunamadı." };
  const buyerText = decision === "buyer_refund"
    ? `“${o.title}” sorun kaydın alıcı lehine sonuçlandı: ödediğin tutar güvence bedeli dahil %100 iade edilir.`
    : `“${o.title}” sorun kaydın incelendi ve satıcı lehine kapatıldı${note ? `: ${note}` : "."}`;
  const sellerText = decision === "buyer_refund"
    ? `“${o.title}” sorun kaydı alıcı lehine sonuçlandı${note ? `: ${note}` : "."} İlan yeniden yayına alındı.`
    : `“${o.title}” sorun kaydı senin lehine kapatıldı; satış tamamlandı.`;
  await notifyUser(o.buyerId, buyerText, "/ikinci-el/panel?sekme=alislar");
  await notifyUser(o.sellerId, sellerText, "/ikinci-el/panel?sekme=satislar");
  return { ok: true };
}

export async function submitMarketReview(buyerId: string, orderId: number, rating: number, comment?: string): Promise<Res> {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { ok: false, error: "Puan 1 ile 5 arasında olmalı." };
  const [o] = await rows<{ id: number; buyerId: string; sellerId: string; status: string }>(sql`
    SELECT id, buyer_id AS "buyerId", seller_id AS "sellerId", status FROM market_orders WHERE id = ${orderId}`);
  if (!o || o.buyerId !== buyerId || o.status !== "completed") return { ok: false, error: "Sadece tamamlanan siparişler değerlendirilebilir." };
  const ins = await rows(sql`
    INSERT INTO market_reviews (order_id, reviewer_id, seller_id, rating, comment)
    VALUES (${orderId}, ${buyerId}, ${o.sellerId}, ${rating}, ${comment?.trim().slice(0, 400) || null})
    ON CONFLICT (order_id) DO NOTHING RETURNING id`);
  if (!ins.length) return { ok: false, error: "Bu siparişi zaten değerlendirdin." };
  await notifyUser(o.sellerId, `Yeni değerlendirme: ${"★".repeat(rating)}${comment ? ` “${comment.slice(0, 80)}”` : ""}`, "/ikinci-el/panel?sekme=satislar", false);
  return { ok: true };
}

/* ================= PANEL VERİSİ ================= */

export async function userMarketDashboard(userId: string) {
  const [incomingOffers, myOffers, sales, purchases] = await Promise.all([
    rows<{
      id: number; listingId: number; listingTitle: string; listingSlug: string; listingPrice: number; buyerName: string; offerPrice: number;
      counterPrice: number | null; message: string | null; status: string; kind: string; swapText: string | null; swapTitle: string | null;
      swapSlug: string | null; expiresAt: string | null; createdAt: string;
    }>(sql`
      SELECT o.id, o.listing_id AS "listingId", l.title AS "listingTitle", l.slug AS "listingSlug", l.price AS "listingPrice",
        ${name("u")} AS "buyerName", o.offer_price AS "offerPrice", o.counter_price AS "counterPrice", o.message, o.status, o.kind,
        o.swap_text AS "swapText", sl.title AS "swapTitle", sl.slug AS "swapSlug", o.expires_at::text AS "expiresAt", o.created_at::text AS "createdAt"
      FROM market_offers o
      JOIN market_listings l ON l.id = o.listing_id
      JOIN users u ON u.id = o.buyer_id LEFT JOIN market_sellers ms_u ON ms_u.user_id = u.id
      LEFT JOIN market_listings sl ON sl.id = o.swap_listing_id
      WHERE l.seller_id = ${userId} AND o.kind <> 'ozel'
      ORDER BY (o.status = 'pending') DESC, o.created_at DESC LIMIT 60`),
    rows<{
      id: number; listingId: number; listingTitle: string; listingSlug: string; listingPrice: number; offerPrice: number; counterPrice: number | null;
      status: string; kind: string; sellerReply: string | null; expiresAt: string | null; createdAt: string;
    }>(sql`
      SELECT o.id, o.listing_id AS "listingId", l.title AS "listingTitle", l.slug AS "listingSlug", l.price AS "listingPrice",
        o.offer_price AS "offerPrice", o.counter_price AS "counterPrice", o.status, o.kind, o.seller_reply AS "sellerReply",
        o.expires_at::text AS "expiresAt", o.created_at::text AS "createdAt"
      FROM market_offers o JOIN market_listings l ON l.id = o.listing_id
      WHERE o.buyer_id = ${userId}
      ORDER BY (o.status IN ('countered','accepted')) DESC, o.created_at DESC LIMIT 60`),
    rows<{
      id: number; orderCode: string; listingTitle: string; listingSlug: string; buyerName: string; extraCount: number;
      itemPrice: number; bundleDiscount: number; sellerCommission: number; shippingFee: number; totalPaid: number; deliveryMethod: string; status: string;
      shippingCarrier: string | null; trackingCode: string | null; shippingAddress: string | null; buyerNote: string | null;
      disputeReason: string | null; disputeDetails: string | null; disputePhotos: string[]; sellerResponse: string | null;
      closeNote: string | null; createdAt: string; threadId: number | null;
    }>(sql`
      SELECT o.id, o.order_code AS "orderCode", l.title AS "listingTitle", l.slug AS "listingSlug", ${name("u")} AS "buyerName",
        coalesce(array_length(o.bundle_listing_ids, 1), 0) AS "extraCount",
        o.item_price AS "itemPrice", o.bundle_discount AS "bundleDiscount", o.seller_commission AS "sellerCommission",
        o.shipping_fee AS "shippingFee", o.total_paid AS "totalPaid", o.delivery_method AS "deliveryMethod", o.status,
        o.shipping_carrier AS "shippingCarrier", o.tracking_code AS "trackingCode",
        CASE WHEN o.status IN ('awaiting_shipment','shipped','disputed') THEN o.shipping_address END AS "shippingAddress",
        o.buyer_note AS "buyerNote", o.dispute_reason AS "disputeReason", o.dispute_details AS "disputeDetails",
        o.dispute_photos AS "disputePhotos", o.seller_response AS "sellerResponse", o.close_note AS "closeNote",
        o.created_at::text AS "createdAt",
        (SELECT t.id FROM market_threads t WHERE t.listing_id = o.listing_id AND t.buyer_id = o.buyer_id) AS "threadId"
      FROM market_orders o
      JOIN market_listings l ON l.id = o.listing_id
      JOIN users u ON u.id = o.buyer_id LEFT JOIN market_sellers ms_u ON ms_u.user_id = u.id
      WHERE o.seller_id = ${userId}
      ORDER BY (o.status IN ('awaiting_shipment','disputed')) DESC, o.created_at DESC LIMIT 60`),
    rows<{
      id: number; orderCode: string; listingTitle: string; listingSlug: string; sellerName: string; extraCount: number;
      itemPrice: number; bundleDiscount: number; buyerProtectionFee: number; couponDiscount: number; shippingFee: number; totalPaid: number;
      deliveryMethod: string; status: string; shippingCarrier: string | null; trackingCode: string | null; hasReview: boolean;
      disputeReason: string | null; sellerResponse: string | null; closeNote: string | null; shippedAt: string | null; createdAt: string; threadId: number | null;
    }>(sql`
      SELECT o.id, o.order_code AS "orderCode", l.title AS "listingTitle", l.slug AS "listingSlug", ${name("u")} AS "sellerName",
        coalesce(array_length(o.bundle_listing_ids, 1), 0) AS "extraCount",
        o.item_price AS "itemPrice", o.bundle_discount AS "bundleDiscount", o.buyer_protection_fee AS "buyerProtectionFee",
        o.coupon_discount AS "couponDiscount", o.shipping_fee AS "shippingFee",
        o.total_paid AS "totalPaid", o.delivery_method AS "deliveryMethod", o.status,
        o.shipping_carrier AS "shippingCarrier", o.tracking_code AS "trackingCode",
        (r.id IS NOT NULL) AS "hasReview", o.dispute_reason AS "disputeReason", o.seller_response AS "sellerResponse",
        o.close_note AS "closeNote", o.shipped_at::text AS "shippedAt", o.created_at::text AS "createdAt",
        (SELECT t.id FROM market_threads t WHERE t.listing_id = o.listing_id AND t.buyer_id = o.buyer_id) AS "threadId"
      FROM market_orders o
      JOIN market_listings l ON l.id = o.listing_id
      JOIN users u ON u.id = o.seller_id LEFT JOIN market_sellers ms_u ON ms_u.user_id = u.id
      LEFT JOIN market_reviews r ON r.order_id = o.id
      WHERE o.buyer_id = ${userId}
      ORDER BY (o.status IN ('shipped','awaiting_shipment')) DESC, o.created_at DESC LIMIT 60`),
  ]);
  return { incomingOffers, myOffers, sales, purchases };
}

export async function sellerReviews(sellerId: string, limit = 6) {
  return rows<{ id: number; rating: number; comment: string | null; reviewerName: string; createdAt: string }>(sql`
    SELECT r.id, r.rating, r.comment, ${name("u")} AS "reviewerName", r.created_at::text AS "createdAt"
    FROM market_reviews r JOIN users u ON u.id = r.reviewer_id LEFT JOIN market_sellers ms_u ON ms_u.user_id = u.id
    WHERE r.seller_id = ${sellerId}
    ORDER BY r.created_at DESC LIMIT ${limit}`);
}

/** Yönetim: incelemedeki ve riskli siparişler. */
export async function adminOrders() {
  return rows<{
    id: number; orderCode: string; title: string; itemPrice: number; buyerProtectionFee: number; totalPaid: number; status: string;
    buyer: string; seller: string; deliveryMethod: string; disputeReason: string | null; disputeDetails: string | null; disputePhotos: string[];
    sellerResponse: string | null; createdAt: string; risk: string[];
  }>(sql`
    SELECT o.id, o.order_code AS "orderCode", l.title, o.item_price AS "itemPrice", o.buyer_protection_fee AS "buyerProtectionFee",
      o.total_paid AS "totalPaid", o.status, coalesce('@' || ub.handle, ub.email) AS buyer, coalesce('@' || us.handle, us.email) AS seller,
      o.delivery_method AS "deliveryMethod", o.dispute_reason AS "disputeReason", o.dispute_details AS "disputeDetails",
      o.dispute_photos AS "disputePhotos", o.seller_response AS "sellerResponse", o.created_at::text AS "createdAt",
      array_remove(ARRAY[
        CASE WHEN us.created_at > now() - interval '7 days' THEN 'Yeni satıcı hesabı' END,
        CASE WHEN ub.created_at > now() - interval '2 days' THEN 'Yeni alıcı hesabı' END,
        CASE WHEN o.item_price >= 200000 THEN 'Yüksek tutar' END,
        CASE WHEN (SELECT count(*) FROM market_orders o2 WHERE o2.seller_id = o.seller_id AND o2.status IN ('disputed','refunded')) >= 2 THEN 'Satıcıda tekrarlayan iade' END,
        CASE WHEN o.shipping_address IS NOT NULL AND (SELECT count(DISTINCT o3.buyer_id) FROM market_orders o3 WHERE o3.shipping_address = o.shipping_address) > 1 THEN 'Aynı adres farklı alıcılar' END,
        CASE WHEN ub.email_verified_at IS NULL THEN 'Alıcı e-postası doğrulanmamış' END
      ], NULL) AS risk
    FROM market_orders o
    JOIN market_listings l ON l.id = o.listing_id
    JOIN users ub ON ub.id = o.buyer_id
    JOIN users us ON us.id = o.seller_id
    ORDER BY (o.status = 'disputed') DESC, o.created_at DESC LIMIT 60`);
}
