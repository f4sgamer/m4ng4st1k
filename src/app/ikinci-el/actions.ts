"use server";
/**
 * İkinci El Pazarı sunucu işlemleri (Server Actions). İstemci bileşenleri bu fonksiyonları doğrudan çağırır;
 * Next.js kaynak (Origin) denetimini kendisi yapar. Her işlem: oturum → hız sınırı → iş kuralı → sayfa yenileme.
 */
import { refresh } from "next/cache";
import { after } from "next/server";
import { allow, currentUser, type User } from "@/lib/auth";
import { SHOW_SECONDHAND } from "@/lib/config";
import {
  bulkReprice,
  createBulkListings,
  createMarketListing,
  notifyPriceDrop,
  updateSellerListing,
  type BulkCommon,
  type BulkItem,
  type CreateListingInput,
  type ListingAction,
} from "@/lib/market";
import { markNotificationsRead } from "@/lib/market-notify";
import {
  createMarketOffer,
  createMarketOrder,
  respondMarketOffer,
  sendSpecialOfferToFans,
  submitMarketReview,
  updateMarketOrder,
  type CreateOrderInput,
  type OfferDecision,
  type OrderAction,
} from "@/lib/market-orders";
import {
  buyPromotion,
  cancelTopup,
  createTopup,
  redeemBalanceCoupon,
  subscribePro,
  updateSellerSettings,
} from "@/lib/market-revenue";
import { PRO_PLANS, type ProPlan } from "@/lib/market-shared";
import {
  createSavedSearch,
  deleteSavedSearch,
  onListingPublished,
  openThread,
  reportListing,
  sendMessage,
  toggleFavorite,
  toggleFollowSeller,
} from "@/lib/market-social";

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const fail = (error: string) => ({ ok: false as const, error });

type Fail = { ok: false; error: string };
async function guard(key: string, max: number, minutes: number): Promise<User | Fail> {
  const u = await currentUser();
  if (!u) return fail("Bu işlem için giriş yapmalısın.");
  if (!allow(`${key}:${u.id}`, max, minutes)) return fail("Çok sık işlem yapıyorsun, biraz bekle.");
  return u;
}
/**
 * Yeni ilan, teklif, sipariş, bakiye gibi başlatan işlemler. Pazar kapalıyken yalnızca yönetici deneyebilir;
 * önceden açılmış siparişler guard() ile sonuçlandırılmaya devam eder.
 */
async function guardOpen(key: string, max: number, minutes: number): Promise<User | Fail> {
  const u = await guard(key, max, minutes);
  if (isUser(u) && !SHOW_SECONDHAND && u.role !== "admin") return fail("İkinci el pazarı henüz açık değil.");
  return u;
}
const isUser = (x: User | Fail): x is User => "id" in x;
const int = (v: unknown) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : 0);

/* ---------- İlanlar ---------- */

export async function createListingAction(input: CreateListingInput): Promise<ActionResult<{ slug: string }>> {
  const u = await guardOpen("ilan", 30, 10);
  if (!isUser(u)) return u;
  const res = await createMarketListing(u.id, input);
  if (!res.ok) return res;
  after(() => onListingPublished(res.id));
  return { ok: true, slug: res.slug };
}

export async function bulkCreateAction(items: BulkItem[], common: BulkCommon): Promise<ActionResult<{ created: number; errors: string[] }>> {
  const u = await guardOpen("toplu-ilan", 5, 10);
  if (!isUser(u)) return u;
  if (!Array.isArray(items)) return fail("Geçersiz veri.");
  const res = await createBulkListings(u.id, items, common);
  if (!res.ok) return res;
  after(async () => {
    for (const c of res.created) await onListingPublished(c.id);
  });
  refresh();
  return { ok: true, created: res.created.length, errors: res.errors };
}

export async function listingAction(listingId: number, action: ListingAction, opts: { priceTl?: number; swapOk?: boolean; swapWants?: string } = {}): Promise<ActionResult> {
  const u = await guard("ilan-duzen", 60, 10);
  if (!isUser(u)) return u;
  if (!["sold", "active", "removed", "price", "swap"].includes(action)) return fail("Geçersiz işlem.");
  const res = await updateSellerListing(u.id, int(listingId), action, opts);
  if (!res.ok) return fail(res.error ?? "İşlem başarısız.");
  if (res.priceDrop) {
    const drop = res.priceDrop;
    after(() => notifyPriceDrop(int(listingId), drop.from, drop.to));
  }
  refresh();
  return { ok: true };
}

export async function bulkRepriceAction(pct: number): Promise<ActionResult<{ changed: number }>> {
  const u = await guard("toplu-fiyat", 5, 10);
  if (!isUser(u)) return u;
  const res = await bulkReprice(u.id, Number(pct));
  if (!res.ok) return fail(res.error ?? "İşlem başarısız.");
  refresh();
  return { ok: true, changed: res.changed ?? 0 };
}

export async function specialOfferAction(listingId: number, priceTl: number): Promise<ActionResult<{ sent: number }>> {
  const u = await guardOpen("ozel-teklif", 10, 60);
  if (!isUser(u)) return u;
  const res = await sendSpecialOfferToFans(u.id, int(listingId), Number(priceTl));
  if (res.ok) refresh();
  return res;
}

/* ---------- Gelir: öne çıkarma, cüzdan, Pro ---------- */

export async function buyPromotionAction(listingId: number, packageKey: string): Promise<ActionResult<{ free?: boolean }>> {
  const u = await guardOpen("doping", 20, 10);
  if (!isUser(u)) return u;
  const res = await buyPromotion(u.id, int(listingId), String(packageKey));
  if (res.ok) refresh();
  return res;
}

export async function createTopupAction(amountTl: number): Promise<ActionResult<{ reference: string; bonus: number }>> {
  const u = await guardOpen("bakiye", 5, 60);
  if (!isUser(u)) return u;
  const res = await createTopup(u.id, Math.round(Number(amountTl) * 100));
  if (res.ok) refresh();
  return res;
}

export async function cancelTopupAction(topupId: number): Promise<ActionResult> {
  const u = await guard("bakiye-iptal", 10, 10);
  if (!isUser(u)) return u;
  const res = await cancelTopup(u.id, int(topupId));
  if (res.ok) refresh();
  return res;
}

export async function redeemCouponAction(code: string): Promise<ActionResult<{ amount: number }>> {
  const u = await guardOpen("kupon", 10, 30);
  if (!isUser(u)) return u;
  const res = await redeemBalanceCoupon(u.id, String(code ?? ""));
  if (res.ok) refresh();
  return res;
}

export async function subscribeProAction(plan: string): Promise<ActionResult> {
  const u = await guardOpen("pro", 5, 10);
  if (!isUser(u)) return u;
  if (!Object.hasOwn(PRO_PLANS, plan)) return fail("Geçersiz plan.");
  const res = await subscribePro(u.id, plan as ProPlan);
  if (res.ok) refresh();
  return res;
}

export async function saveSellerSettingsAction(input: {
  shopName?: string; shopBio?: string; vacationDays?: number; vacationNote?: string; bundleMin?: number; bundlePct?: number; proAutoRenew?: boolean;
}): Promise<ActionResult> {
  const u = await guard("ayar", 20, 10);
  if (!isUser(u)) return u;
  const res = await updateSellerSettings(u.id, input ?? {});
  if (res.ok) refresh();
  return res;
}

/* ---------- Teklifler ---------- */

export async function createOfferAction(input: {
  listingId: number; kind?: "fiyat" | "takas"; offerPriceTl?: number; message?: string; swapListingId?: number | null; swapText?: string;
}): Promise<ActionResult> {
  const u = await guardOpen("teklif", 20, 10);
  if (!isUser(u)) return u;
  const res = await createMarketOffer(u.id, { ...input, listingId: int(input?.listingId) });
  if (res.ok) refresh();
  return res;
}

export async function respondOfferAction(offerId: number, decision: OfferDecision, opts: { reply?: string; counterTl?: number } = {}): Promise<ActionResult> {
  const u = await guard("teklif-yanit", 60, 10);
  if (!isUser(u)) return u;
  if (!["accepted", "rejected", "cancelled", "counter", "accept_counter", "reject_counter"].includes(decision)) return fail("Geçersiz işlem.");
  const res = await respondMarketOffer(u.id, int(offerId), decision, opts);
  if (res.ok) refresh();
  return res;
}

/* ---------- Siparişler ---------- */

export async function createOrderAction(input: CreateOrderInput): Promise<ActionResult<{ orderCode: string }>> {
  const u = await guardOpen("siparis", 10, 10);
  if (!isUser(u)) return u;
  const res = await createMarketOrder(u.id, { ...input, listingId: int(input?.listingId) });
  if (res.ok) refresh();
  return res;
}

export async function orderAction(
  orderId: number,
  action: OrderAction,
  opts: { carrier?: string; tracking?: string; reason?: string; details?: string; photos?: string[]; response?: string } = {},
): Promise<ActionResult> {
  const u = await guard("siparis-islem", 60, 10);
  if (!isUser(u)) return u;
  if (!["ship", "complete", "dispute", "cancel", "respond"].includes(action)) return fail("Geçersiz işlem.");
  const res = await updateMarketOrder(u.id, int(orderId), action, opts);
  if (res.ok) refresh();
  return res;
}

export async function reviewAction(orderId: number, rating: number, comment?: string): Promise<ActionResult> {
  const u = await guard("degerlendirme", 20, 10);
  if (!isUser(u)) return u;
  const res = await submitMarketReview(u.id, int(orderId), Number(rating), comment);
  if (res.ok) refresh();
  return res;
}

/* ---------- Etkileşim ---------- */

export async function toggleFavoriteAction(listingId: number): Promise<ActionResult<{ favorited: boolean }>> {
  const u = await guard("favori", 60, 10);
  if (!isUser(u)) return u;
  const res = await toggleFavorite(u.id, int(listingId));
  if (res.ok) refresh();
  return res;
}

export async function saveSearchAction(input: { q?: string; seriesId?: number | null; volumeId?: number | null; maxPriceTl?: number | null; city?: string | null }): Promise<ActionResult> {
  const u = await guard("arama-alarm", 20, 10);
  if (!isUser(u)) return u;
  const res = await createSavedSearch(u.id, input ?? {});
  if (res.ok) refresh();
  return res;
}

export async function deleteSearchAction(id: number): Promise<ActionResult> {
  const u = await guard("arama-sil", 30, 10);
  if (!isUser(u)) return u;
  const res = await deleteSavedSearch(u.id, int(id));
  if (res.ok) refresh();
  return res;
}

export async function toggleFollowAction(sellerId: string): Promise<ActionResult<{ following: boolean }>> {
  const u = await guard("takip", 30, 10);
  if (!isUser(u)) return u;
  if (typeof sellerId !== "string" || !/^[0-9a-f-]{36}$/i.test(sellerId)) return fail("Geçersiz satıcı.");
  const res = await toggleFollowSeller(u.id, sellerId);
  if (res.ok) refresh();
  return res;
}

export async function reportAction(listingId: number, reason: string, details?: string): Promise<ActionResult> {
  const u = await guard("sikayet", 10, 60);
  if (!isUser(u)) return u;
  return reportListing(u.id, int(listingId), String(reason), details);
}

/** İlan sayfasındaki "Satıcıya mesaj gönder": konuşmayı açar (istemci konuşma sayfasına geçer). */
export async function openThreadAction(listingId: number): Promise<ActionResult<{ threadId: number }>> {
  const u = await guardOpen("mesaj-ac", 30, 10);
  if (!isUser(u)) return u;
  return openThread(u.id, int(listingId));
}

export async function sendMessageAction(threadId: number, body: string): Promise<ActionResult<{ masked: boolean }>> {
  const u = await guard("mesaj", 40, 5);
  if (!isUser(u)) return u;
  const res = await sendMessage(u.id, int(threadId), String(body ?? ""));
  if (res.ok) refresh();
  return res;
}

export async function markNotificationsReadAction(): Promise<ActionResult> {
  const u = await currentUser();
  if (!u) return fail("Giriş yapmalısın.");
  await markNotificationsRead(u.id);
  refresh();
  return { ok: true };
}
