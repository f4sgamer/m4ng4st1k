/**
 * Mangastik İkinci El gelir çekirdeği: bakiye (cüzdan), bakiye yükleme, öne çıkarma paketleri,
 * Pro Dükkan aboneliği ve kampanya kuponları. Tüm tutarlar kuruştur.
 *
 * Önemli: Satış kazançları bakiyeye YAZILMAZ. Gerçek ödeme altyapısı (iyzico/PayTR pazar yeri) bağlanana kadar
 * siparişlerde para el değiştirmediğinden, sahte siparişle bakiye üretilmesini önlemek için bakiye yalnızca
 * yönetici onaylı yüklemeler, kuponlar ve yönetici işlemleriyle artar.
 */
import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb, rows, rowsOn } from "@/db/client";
import { notifyUser } from "./market-notify";
import {
  HOME_SHOWCASE_SLOTS,
  MARKET_LIMITS,
  PRO_PLANS,
  PROMOTION_PACKAGES,
  PROMOTION_LABELS,
  TOPUP_MAX_KURUS,
  TOPUP_MIN_KURUS,
  topupBonus,
  type PromotionKind,
  type ProPlan,
} from "./market-shared";
import { formatPrice } from "./text";

type Exec = { execute: (q: ReturnType<typeof sql>) => Promise<unknown> };
type Res<T = object> = ({ ok: true } & T) | { ok: false; error: string };

/* ---------------- Cüzdan ---------------- */

export async function walletBalance(userId: string): Promise<number> {
  const [w] = await rows<{ balance: number }>(sql`SELECT balance FROM market_wallets WHERE user_id = ${userId}`);
  return w?.balance ?? 0;
}

async function credit(tx: Exec, userId: string, amount: number, kind: string, note: string, refId: number | null = null) {
  if (amount <= 0) return;
  await rowsOn(tx, sql`
    INSERT INTO market_wallets (user_id, balance) VALUES (${userId}, ${amount})
    ON CONFLICT (user_id) DO UPDATE SET balance = market_wallets.balance + ${amount}, updated_at = now()
    RETURNING balance`);
  await rowsOn(tx, sql`INSERT INTO market_wallet_tx (user_id, amount, kind, note, ref_id) VALUES (${userId}, ${amount}, ${kind}, ${note}, ${refId}) RETURNING id`);
}

/** Bakiye yetersizse false döner; işlem içinde çağrılmalıdır. */
async function debit(tx: Exec, userId: string, amount: number, kind: string, note: string, refId: number | null = null): Promise<boolean> {
  if (amount <= 0) return true;
  const ok = await rowsOn<{ balance: number }>(tx, sql`
    UPDATE market_wallets SET balance = balance - ${amount}, updated_at = now()
    WHERE user_id = ${userId} AND balance >= ${amount} RETURNING balance`);
  if (!ok.length) return false;
  await rowsOn(tx, sql`INSERT INTO market_wallet_tx (user_id, amount, kind, note, ref_id) VALUES (${userId}, ${-amount}, ${kind}, ${note}, ${refId}) RETURNING id`);
  return true;
}

export async function walletHistory(userId: string, limit = 40) {
  return rows<{ id: number; amount: number; kind: string; note: string | null; createdAt: string }>(sql`
    SELECT id, amount, kind, note, created_at::text AS "createdAt" FROM market_wallet_tx
    WHERE user_id = ${userId} ORDER BY created_at DESC, id DESC LIMIT ${limit}`);
}

/** Yönetici: kullanıcıya bakiye ekler (kampanya, telafi). */
export async function adminGrantBalance(userId: string, amount: number, note: string): Promise<Res> {
  if (!Number.isInteger(amount) || amount <= 0 || amount > TOPUP_MAX_KURUS) return { ok: false, error: "Geçersiz tutar." };
  const db = await getDb();
  await db.transaction(async (tx) => credit(tx, userId, amount, "admin", note.slice(0, 200) || "Yönetici bakiye tanımı"));
  await notifyUser(userId, `Hesabına ${formatPrice(amount)} Mangastik bakiyesi tanımlandı.`, "/ikinci-el/cuzdan");
  return { ok: true };
}

/* ---------------- Bakiye yükleme (havale/EFT) ---------------- */

export function bankInfo() {
  const iban = process.env.MARKET_IBAN?.trim() || null;
  const name = process.env.MARKET_IBAN_NAME?.trim() || null;
  const bank = process.env.MARKET_BANK_NAME?.trim() || null;
  return iban && name ? { iban, name, bank } : null;
}

export async function createTopup(userId: string, amountKurus: number): Promise<Res<{ reference: string; bonus: number }>> {
  if (!Number.isInteger(amountKurus) || amountKurus < TOPUP_MIN_KURUS || amountKurus > TOPUP_MAX_KURUS) {
    return { ok: false, error: `Yükleme tutarı ${formatPrice(TOPUP_MIN_KURUS)} ile ${formatPrice(TOPUP_MAX_KURUS)} arasında olmalı.` };
  }
  const [pending] = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM market_topups WHERE user_id = ${userId} AND status = 'pending'`);
  if ((pending?.n ?? 0) >= 3) return { ok: false, error: "Onay bekleyen 3 yükleme talebin var. Önce onları tamamla veya iptal et." };
  const reference = `MNG${randomBytes(4).toString("hex").toUpperCase()}`;
  const bonus = topupBonus(amountKurus);
  await rows(sql`INSERT INTO market_topups (user_id, amount, bonus, method, reference) VALUES (${userId}, ${amountKurus}, ${bonus}, 'havale', ${reference}) RETURNING id`);
  return { ok: true, reference, bonus };
}

export async function cancelTopup(userId: string, topupId: number): Promise<Res> {
  const r = await rows(sql`UPDATE market_topups SET status = 'cancelled', decided_at = now() WHERE id = ${topupId} AND user_id = ${userId} AND status = 'pending' RETURNING id`);
  return r.length ? { ok: true } : { ok: false, error: "Talep iptal edilemez." };
}

export async function userTopups(userId: string) {
  return rows<{ id: number; amount: number; bonus: number; reference: string; status: string; adminNote: string | null; createdAt: string }>(sql`
    SELECT id, amount, bonus, reference, status, admin_note AS "adminNote", created_at::text AS "createdAt"
    FROM market_topups WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT 20`);
}

export async function decideTopup(topupId: number, approve: boolean, note?: string): Promise<Res> {
  const db = await getDb();
  const res = await db.transaction(async (tx) => {
    const [t] = await rowsOn<{ id: number; userId: string; amount: number; bonus: number; reference: string }>(tx, sql`
      UPDATE market_topups SET status = ${approve ? "approved" : "rejected"}, decided_at = now(), admin_note = ${note?.slice(0, 200) || null}
      WHERE id = ${topupId} AND status = 'pending'
      RETURNING id, user_id AS "userId", amount, bonus, reference`);
    if (!t) return null;
    if (approve) {
      await credit(tx, t.userId, t.amount, "topup", `Havale/EFT yükleme ${t.reference}`, t.id);
      if (t.bonus > 0) await credit(tx, t.userId, t.bonus, "bonus", `Yükleme bonusu ${t.reference}`, t.id);
    }
    return t;
  });
  if (!res) return { ok: false, error: "Talep bulunamadı veya zaten işlenmiş." };
  await notifyUser(
    res.userId,
    approve
      ? `${res.reference} bakiye yüklemen onaylandı: ${formatPrice(res.amount + res.bonus)} hesabında${res.bonus ? ` (${formatPrice(res.bonus)} bonus dahil)` : ""}.`
      : `${res.reference} bakiye yükleme talebin onaylanmadı${note ? `: ${note}` : ""}.`,
    "/ikinci-el/cuzdan",
  );
  return { ok: true };
}

/* ---------------- Pro Dükkan ---------------- */

export type SellerSettings = {
  userId: string;
  shopName: string | null;
  shopBio: string | null;
  proUntil: string | null;
  isPro: boolean;
  proPlan: string | null;
  proAutoRenew: boolean;
  freeBumps: number;
  vacationUntil: string | null;
  onVacation: boolean;
  vacationNote: string | null;
  bundleMin: number;
  bundlePct: number;
};

/** Pro ise ve 30 günlük dönem dolduysa ücretsiz yenileme hakkını tazeler. */
async function refreshFreeBumps(tx: Exec, userId: string) {
  await rowsOn(tx, sql`
    UPDATE market_sellers SET free_bumps = ${MARKET_LIMITS.proFreeBumps}, free_bumps_reset_at = now()
    WHERE user_id = ${userId} AND pro_until > now()
      AND (free_bumps_reset_at IS NULL OR free_bumps_reset_at < now() - interval '30 days')
    RETURNING user_id`);
}

export async function sellerSettings(userId: string): Promise<SellerSettings> {
  const db = await getDb();
  await refreshFreeBumps(db, userId);
  const [r] = await rows<SellerSettings>(sql`
    SELECT ${userId}::uuid AS "userId", ms.shop_name AS "shopName", ms.shop_bio AS "shopBio",
      ms.pro_until::text AS "proUntil", coalesce(ms.pro_until > now(), false) AS "isPro",
      ms.pro_plan AS "proPlan", coalesce(ms.pro_auto_renew, true) AS "proAutoRenew",
      CASE WHEN ms.pro_until > now() THEN coalesce(ms.free_bumps, 0) ELSE 0 END::int AS "freeBumps",
      ms.vacation_until::text AS "vacationUntil", coalesce(ms.vacation_until > now(), false) AS "onVacation",
      ms.vacation_note AS "vacationNote", coalesce(ms.bundle_min, 0)::int AS "bundleMin", coalesce(ms.bundle_pct, 0)::int AS "bundlePct"
    FROM (SELECT 1) one LEFT JOIN market_sellers ms ON ms.user_id = ${userId}`);
  return r;
}

export async function isProSeller(userId: string): Promise<boolean> {
  const [r] = await rows<{ pro: boolean }>(sql`SELECT coalesce(bool_or(pro_until > now()), false) AS pro FROM market_sellers WHERE user_id = ${userId}`);
  return Boolean(r?.pro);
}

/** Kendiliğinden yenilenecek üyelikler: bitişine 12 saatten az kalmış veya son 3 günde bitmiş. */
const RENEW_DUE = sql`pro_auto_renew AND pro_until IS NOT NULL AND pro_until < now() + interval '12 hours' AND pro_until > now() - interval '3 days'`;

export async function subscribePro(userId: string, plan: ProPlan, auto = false): Promise<Res> {
  const p = PRO_PLANS[plan];
  if (!p) return { ok: false, error: "Geçersiz plan." };
  const db = await getDb();
  const ok = await db.transaction(async (tx) => {
    // Zamanlayıcı ile yöneticinin elle taraması çakışırsa ikincisi kilitten sonra yenilenmiş kaydı görür; iki kez tahsil edilmez.
    if (auto && !(await rowsOn(tx, sql`SELECT 1 FROM market_sellers WHERE user_id = ${userId} AND ${RENEW_DUE} FOR UPDATE`)).length) return null;
    const paid = await debit(tx, userId, p.priceKurus, "subscription", `${p.label}${auto ? " (otomatik yenileme)" : ""}`);
    if (!paid) return false;
    await rowsOn(tx, sql`
      INSERT INTO market_sellers (user_id, pro_until, pro_plan, free_bumps, free_bumps_reset_at)
      VALUES (${userId}, now() + make_interval(days => ${p.days}), ${plan}, ${MARKET_LIMITS.proFreeBumps}, now())
      ON CONFLICT (user_id) DO UPDATE SET
        pro_until = greatest(coalesce(market_sellers.pro_until, now()), now()) + make_interval(days => ${p.days}),
        pro_plan = ${plan},
        free_bumps = CASE WHEN market_sellers.pro_until IS NULL OR market_sellers.pro_until < now() THEN ${MARKET_LIMITS.proFreeBumps} ELSE market_sellers.free_bumps END,
        free_bumps_reset_at = CASE WHEN market_sellers.pro_until IS NULL OR market_sellers.pro_until < now() THEN now() ELSE market_sellers.free_bumps_reset_at END,
        updated_at = now()
      RETURNING user_id`);
    return true;
  });
  if (ok === null) return { ok: true };
  if (!ok) return { ok: false, error: `Bakiyen yetersiz. ${p.label} için ${formatPrice(p.priceKurus)} gerekli.` };
  await notifyUser(userId, `${p.label} aktif! Dükkan sayfanı ve Pro araçlarını kullanmaya başlayabilirsin.`, "/ikinci-el/ayarlar");
  return { ok: true };
}

export async function updateSellerSettings(
  userId: string,
  input: { shopName?: string; shopBio?: string; vacationDays?: number; vacationNote?: string; bundleMin?: number; bundlePct?: number; proAutoRenew?: boolean },
): Promise<Res> {
  const pro = await isProSeller(userId);
  const shopName = input.shopName?.trim().slice(0, 40) || null;
  const shopBio = input.shopBio?.trim().slice(0, 500) || null;
  if ((shopName || shopBio) && !pro) return { ok: false, error: "Dükkan adı ve açıklaması Pro Dükkan özelliğidir." };
  const vacDays = Number(input.vacationDays);
  const vacation = Number.isFinite(vacDays) && vacDays > 0 ? Math.min(60, Math.round(vacDays)) : 0;
  const bundleMin = Math.round(Number(input.bundleMin) || 0);
  const bundlePct = Math.round(Number(input.bundlePct) || 0);
  if (bundleMin !== 0 && (bundleMin < 2 || bundleMin > 10)) return { ok: false, error: "Paket indirimi için en az 2, en fazla 10 ilan seçilebilir." };
  if (bundlePct < 0 || bundlePct > 30) return { ok: false, error: "Paket indirimi %0–30 arasında olmalı." };
  await rows(sql`
    INSERT INTO market_sellers (user_id, shop_name, shop_bio, vacation_until, vacation_note, bundle_min, bundle_pct, pro_auto_renew)
    VALUES (${userId}, ${shopName}, ${shopBio}, ${vacation ? sql`now() + make_interval(days => ${vacation})` : sql`NULL`}, ${input.vacationNote?.trim().slice(0, 200) || null}, ${bundleMin}, ${bundlePct}, ${input.proAutoRenew !== false})
    ON CONFLICT (user_id) DO UPDATE SET
      shop_name = CASE WHEN ${pro} THEN excluded.shop_name ELSE market_sellers.shop_name END,
      shop_bio = CASE WHEN ${pro} THEN excluded.shop_bio ELSE market_sellers.shop_bio END,
      vacation_until = excluded.vacation_until,
      vacation_note = excluded.vacation_note,
      bundle_min = excluded.bundle_min,
      bundle_pct = excluded.bundle_pct,
      pro_auto_renew = excluded.pro_auto_renew,
      updated_at = now()
    RETURNING user_id`);
  return { ok: true };
}

/* ---------------- Öne çıkarma (doping) ---------------- */

export async function showcaseAvailability(): Promise<{ used: number; slots: number; nextFreeAt: string | null }> {
  const [r] = await rows<{ used: number; nextFreeAt: string | null }>(sql`
    SELECT count(DISTINCT p.listing_id)::int AS used, min(p.ends_at)::text AS "nextFreeAt"
    FROM market_promotions p JOIN market_listings m ON m.id = p.listing_id AND m.status = 'active'
    WHERE p.kind = 'vitrin' AND p.starts_at <= now() AND p.ends_at > now()`);
  return { used: r?.used ?? 0, slots: HOME_SHOWCASE_SLOTS, nextFreeAt: r?.nextFreeAt ?? null };
}

export async function activePromotionsForListing(listingId: number) {
  return rows<{ kind: PromotionKind; endsAt: string }>(sql`
    SELECT kind, max(ends_at)::text AS "endsAt" FROM market_promotions
    WHERE listing_id = ${listingId} AND ends_at > now() AND kind <> 'yenile'
    GROUP BY kind`);
}

export async function buyPromotion(userId: string, listingId: number, packageKey: string): Promise<Res<{ free?: boolean }>> {
  const pkg = PROMOTION_PACKAGES.find((p) => p.key === packageKey);
  if (!pkg) return { ok: false, error: "Geçersiz paket." };
  const db = await getDb();
  const out = await db.transaction(async (tx): Promise<Res<{ free?: boolean }>> => {
    const [l] = await rowsOn<{ id: number; sellerId: string; status: string; flagged: boolean; title: string; seriesId: number | null }>(tx, sql`
      SELECT id, seller_id AS "sellerId", status, flagged, title, series_id AS "seriesId" FROM market_listings WHERE id = ${listingId} FOR UPDATE`);
    if (!l || l.sellerId !== userId) return { ok: false, error: "İlan bulunamadı." };
    if (l.status !== "active" || l.flagged) return { ok: false, error: "Yalnızca yayındaki ilanlar öne çıkarılabilir." };
    if (pkg.kinds.includes("seri") && !l.seriesId) return { ok: false, error: "Seri Sayfası Vitrini için ilanın katalogdaki bir seriye bağlı olması gerekir." };

    if (pkg.kinds.includes("vitrin")) {
      const [own] = await rowsOn<{ n: number }>(tx, sql`SELECT count(*)::int AS n FROM market_promotions WHERE listing_id = ${listingId} AND kind = 'vitrin' AND ends_at > now()`);
      if (!own?.n) {
        // Vitrin yerleri kıt; aynı anda yalnızca HOME_SHOWCASE_SLOTS ilan.
        await rowsOn(tx, sql`SELECT pg_advisory_xact_lock(7314001)`);
        const [used] = await rowsOn<{ n: number; next: string | null }>(tx, sql`
          SELECT count(DISTINCT p.listing_id)::int AS n, min(p.ends_at)::text AS next FROM market_promotions p
          JOIN market_listings m ON m.id = p.listing_id AND m.status = 'active'
          WHERE p.kind = 'vitrin' AND p.starts_at <= now() AND p.ends_at > now()`);
        if ((used?.n ?? 0) >= HOME_SHOWCASE_SLOTS) {
          const when = used?.next ? new Date(used.next).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "short", timeStyle: "short" }) : "kısa süre içinde";
          return { ok: false, error: `Ana sayfa vitrini şu an dolu (${HOME_SHOWCASE_SLOTS}/${HOME_SHOWCASE_SLOTS}). İlk yer ${when} açılıyor. Üst Sıra veya Seri Vitrini ile hemen öne çıkabilirsin.` };
        }
      }
    }

    // Pro Dükkan'ın aylık ücretsiz yenilemesi
    let price = pkg.priceKurus;
    let free = false;
    if (pkg.key === "yenile") {
      await refreshFreeBumps(tx, userId);
      const used = await rowsOn(tx, sql`
        UPDATE market_sellers SET free_bumps = free_bumps - 1 WHERE user_id = ${userId} AND pro_until > now() AND free_bumps > 0 RETURNING free_bumps`);
      if (used.length) {
        price = 0;
        free = true;
      }
    }
    if (price > 0) {
      const paid = await debit(tx, userId, price, "promotion", `${pkg.label}: ${l.title.slice(0, 60)}`, listingId);
      if (!paid) return { ok: false, error: `Bakiyen yetersiz. ${pkg.label} için ${formatPrice(price)} gerekli; cüzdanından bakiye yükleyebilirsin.` };
    }

    const share = Math.round(price / pkg.kinds.length);
    for (const kind of pkg.kinds) {
      if (kind === "yenile") {
        await rowsOn(tx, sql`UPDATE market_listings SET bumped_at = now() WHERE id = ${listingId} RETURNING id`);
        await rowsOn(tx, sql`INSERT INTO market_promotions (listing_id, user_id, kind, ends_at, price_paid) VALUES (${listingId}, ${userId}, 'yenile', now(), ${share}) RETURNING id`);
        continue;
      }
      // Aktif aynı tür paket varsa bitişinden itibaren uzatılır (yığılır).
      await rowsOn(tx, sql`
        INSERT INTO market_promotions (listing_id, user_id, kind, starts_at, ends_at, price_paid)
        SELECT ${listingId}, ${userId}, ${kind}, start_at, start_at + make_interval(days => ${pkg.days}), ${share}
        FROM (SELECT greatest(now(), coalesce((SELECT max(ends_at) FROM market_promotions WHERE listing_id = ${listingId} AND kind = ${kind}), now())) AS start_at) s
        RETURNING id`);
    }
    return { ok: true, free };
  });
  if (out.ok) {
    const kinds = pkg.kinds.map((k) => PROMOTION_LABELS[k]).join(", ");
    await notifyUser(userId, `İlanın öne çıkarıldı (${kinds})${out.free ? " — Pro ücretsiz yenileme kullanıldı" : ""}.`, "/ikinci-el/panel", false);
  }
  return out;
}

/* ---------------- Kuponlar ---------------- */

export async function redeemBalanceCoupon(userId: string, rawCode: string): Promise<Res<{ amount: number }>> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 32);
  if (!code) return { ok: false, error: "Kupon kodu gir." };
  const db = await getDb();
  return db.transaction(async (tx): Promise<Res<{ amount: number }>> => {
    const [c] = await rowsOn<{ id: number; kind: string; value: number }>(tx, sql`
      SELECT id, kind, value FROM market_coupons
      WHERE code = ${code} AND active AND used_count < max_uses AND (expires_at IS NULL OR expires_at > now())
      FOR UPDATE`);
    if (!c) return { ok: false, error: "Kupon geçersiz, süresi dolmuş veya kullanım hakkı bitmiş." };
    if (c.kind !== "bakiye") return { ok: false, error: "Bu kupon bakiye kuponu değil; sipariş verirken alıcı güvencesi indirimi olarak kullanılır." };
    const ins = await rowsOn(tx, sql`INSERT INTO market_coupon_uses (coupon_id, user_id) VALUES (${c.id}, ${userId}) ON CONFLICT DO NOTHING RETURNING coupon_id`);
    if (!ins.length) return { ok: false, error: "Bu kuponu daha önce kullandın." };
    await rowsOn(tx, sql`UPDATE market_coupons SET used_count = used_count + 1 WHERE id = ${c.id} RETURNING id`);
    await credit(tx, userId, c.value, "coupon", `Kupon ${code}`, c.id);
    return { ok: true, amount: c.value };
  });
}

/**
 * Sipariş anında güvence kuponu doğrular ve kullanım hakkını düşer (işlem içinde).
 * Çağıran hata dönünce işlemi geri almaz; bu yüzden hak yalnızca bütün koşullar sağlanınca düşülür.
 */
export async function consumeOrderCoupon(tx: Exec, userId: string, rawCode: string | undefined): Promise<{ id: number; pct: number } | { error: string } | null> {
  const code = rawCode?.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 32);
  if (!code) return null;
  const [c] = await rowsOn<{ id: number; kind: string; value: number; firstOrderOnly: boolean }>(tx, sql`
    SELECT id, kind, value, first_order_only AS "firstOrderOnly" FROM market_coupons
    WHERE code = ${code} AND active AND kind = 'guvence' AND used_count < max_uses AND (expires_at IS NULL OR expires_at > now())
    FOR UPDATE`);
  if (!c) return { error: "Kupon geçersiz veya süresi dolmuş." };
  if (c.firstOrderOnly) {
    const [prev] = await rowsOn<{ n: number }>(tx, sql`SELECT count(*)::int AS n FROM market_orders WHERE buyer_id = ${userId} AND status NOT IN ('cancelled')`);
    if ((prev?.n ?? 0) > 0) return { error: "Bu kupon yalnızca ilk siparişte geçerli." };
  }
  const ins = await rowsOn(tx, sql`INSERT INTO market_coupon_uses (coupon_id, user_id) VALUES (${c.id}, ${userId}) ON CONFLICT DO NOTHING RETURNING coupon_id`);
  if (!ins.length) return { error: "Bu kuponu daha önce kullandın." };
  await rowsOn(tx, sql`UPDATE market_coupons SET used_count = used_count + 1 WHERE id = ${c.id} RETURNING id`);
  return { id: c.id, pct: c.value };
}

export async function createCoupon(input: { code: string; kind: string; value: number; maxUses: number; days: number | null; firstOrderOnly: boolean }): Promise<Res> {
  const code = input.code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 32);
  if (code.length < 4) return { ok: false, error: "Kod en az 4 karakter olmalı (A-Z, 0-9, -)." };
  if (input.kind !== "bakiye" && input.kind !== "guvence") return { ok: false, error: "Geçersiz kupon türü." };
  if (input.kind === "guvence" && (input.value < 1 || input.value > 100)) return { ok: false, error: "Güvence indirimi %1–100 olmalı." };
  if (input.kind === "bakiye" && (input.value < 100 || input.value > 100000)) return { ok: false, error: "Bakiye kuponu 1–1.000 TL olmalı." };
  const ins = await rows(sql`
    INSERT INTO market_coupons (code, kind, value, max_uses, expires_at, first_order_only)
    VALUES (${code}, ${input.kind}, ${input.value}, ${Math.max(1, Math.min(100000, input.maxUses))},
      ${input.days ? sql`now() + make_interval(days => ${input.days})` : sql`NULL`}, ${input.firstOrderOnly})
    ON CONFLICT (code) DO NOTHING RETURNING id`);
  return ins.length ? { ok: true } : { ok: false, error: "Bu kod zaten var." };
}

/* ---------------- Otomatik Pro yenileme (zamanlayıcıdan) ---------------- */

export async function autoRenewPro(): Promise<number> {
  const due = await rows<{ userId: string; plan: ProPlan | null }>(sql`
    SELECT user_id AS "userId", pro_plan AS plan FROM market_sellers
    WHERE ${RENEW_DUE}`);
  let n = 0;
  for (const d of due) {
    const plan: ProPlan = d.plan === "yillik" ? "yillik" : "aylik";
    const r = await subscribePro(d.userId, plan, true);
    if (r.ok) n++;
    else {
      const [already] = await rows<{ n: number }>(sql`
        SELECT count(*)::int AS n FROM market_notifications WHERE user_id = ${d.userId} AND text LIKE 'Pro Dükkan yenilenemedi%' AND created_at > now() - interval '1 day'`);
      if (!already?.n) {
        await notifyUser(d.userId, `Pro Dükkan yenilenemedi: bakiyen yetersiz (${formatPrice(PRO_PLANS[plan].priceKurus)} gerekli). Bakiye yükleyerek avantajlarını kaybetme.`, "/ikinci-el/cuzdan");
      }
    }
  }
  return n;
}

/* ---------------- Gelir raporu (yönetim) ---------------- */

export async function revenueReport(days = 30) {
  const [orders] = await rows<{
    gmv: number; commission: number; protection: number; completed: number; open: number; disputed: number; aov: number;
  }>(sql`
    SELECT
      coalesce(sum(item_price - bundle_discount) FILTER (WHERE status = 'completed'), 0)::int AS gmv,
      coalesce(sum(seller_commission) FILTER (WHERE status = 'completed'), 0)::int AS commission,
      coalesce(sum(buyer_protection_fee - coupon_discount) FILTER (WHERE status = 'completed'), 0)::int AS protection,
      count(*) FILTER (WHERE status = 'completed')::int AS completed,
      count(*) FILTER (WHERE status IN ('awaiting_shipment','shipped'))::int AS open,
      count(*) FILTER (WHERE status = 'disputed')::int AS disputed,
      coalesce(avg(item_price) FILTER (WHERE status = 'completed'), 0)::int AS aov
    FROM market_orders WHERE created_at > now() - make_interval(days => ${days})`);
  const byKind = await rows<{ kind: string; total: number; count: number }>(sql`
    SELECT kind, (-sum(amount))::int AS total, count(*)::int AS count FROM market_wallet_tx
    WHERE amount < 0 AND created_at > now() - make_interval(days => ${days}) GROUP BY kind`);
  const [topups] = await rows<{ approved: number; pending: number; pendingCount: number; liability: number }>(sql`
    SELECT
      coalesce(sum(amount) FILTER (WHERE status = 'approved' AND decided_at > now() - make_interval(days => ${days})), 0)::int AS approved,
      coalesce(sum(amount) FILTER (WHERE status = 'pending'), 0)::int AS pending,
      count(*) FILTER (WHERE status = 'pending')::int AS "pendingCount",
      (SELECT coalesce(sum(balance), 0)::int FROM market_wallets) AS liability
    FROM market_topups`);
  const [pro] = await rows<{ active: number }>(sql`SELECT count(*)::int AS active FROM market_sellers WHERE pro_until > now()`);
  const [refunds] = await rows<{ total: number }>(sql`
    SELECT coalesce(sum(amount), 0)::int AS total FROM market_wallet_tx
    WHERE kind = 'refund' AND created_at > now() - make_interval(days => ${days})`);
  // Kaldırılan ilanlara iade edilen öne çıkarma bedeli gelirden düşülür.
  const promo = (byKind.find((k) => k.kind === "promotion")?.total ?? 0) - (refunds?.total ?? 0);
  const subs = byKind.find((k) => k.kind === "subscription")?.total ?? 0;
  return {
    days,
    gmv: orders?.gmv ?? 0,
    commission: orders?.commission ?? 0,
    protection: orders?.protection ?? 0,
    completed: orders?.completed ?? 0,
    open: orders?.open ?? 0,
    disputed: orders?.disputed ?? 0,
    aov: orders?.aov ?? 0,
    promotionRevenue: promo,
    subscriptionRevenue: subs,
    totalRevenue: (orders?.commission ?? 0) + (orders?.protection ?? 0) + promo + subs,
    topupsApproved: topups?.approved ?? 0,
    topupsPending: topups?.pending ?? 0,
    topupsPendingCount: topups?.pendingCount ?? 0,
    walletLiability: topups?.liability ?? 0,
    activePro: pro?.active ?? 0,
  };
}

/* ---------------- Yönetici: ilan kaldırma + kullanılmayan öne çıkarma iadesi ---------------- */

/**
 * İlanı kurallara aykırılık nedeniyle kaldırır; aktif öne çıkarmaların kullanılmayan gün bedelini
 * satıcının bakiyesine orantılı iade eder (adil ve şeffaf: ödenen ama verilemeyen hizmet geri döner).
 */
export async function adminRemoveListing(listingId: number, reason: string): Promise<Res<{ refunded: number }>> {
  const db = await getDb();
  const out = await db.transaction(async (tx): Promise<Res<{ refunded: number; sellerId: string; title: string }>> => {
    const [l] = await rowsOn<{ sellerId: string; title: string; status: string }>(tx, sql`
      SELECT seller_id AS "sellerId", title, status FROM market_listings WHERE id = ${listingId} FOR UPDATE`);
    if (!l) return { ok: false, error: "İlan bulunamadı." };
    if (l.status === "reserved") return { ok: false, error: "İlanın açık siparişi var; önce siparişi sonuçlandır." };
    if (l.status === "removed") return { ok: false, error: "İlan zaten kaldırılmış." };
    const [r] = await rowsOn<{ refund: number }>(tx, sql`
      SELECT coalesce(sum(floor(price_paid * extract(epoch FROM ends_at - greatest(starts_at, now())) / nullif(extract(epoch FROM ends_at - starts_at), 0))), 0)::int AS refund
      FROM market_promotions WHERE listing_id = ${listingId} AND kind <> 'yenile' AND ends_at > now() AND price_paid > 0`);
    await rowsOn(tx, sql`UPDATE market_promotions SET ends_at = now() WHERE listing_id = ${listingId} AND ends_at > now() RETURNING id`);
    await rowsOn(tx, sql`UPDATE market_listings SET status = 'removed', flagged = false, updated_at = now() WHERE id = ${listingId} RETURNING id`);
    await rowsOn(tx, sql`UPDATE market_reports SET status = 'closed' WHERE listing_id = ${listingId} AND status = 'open' RETURNING id`);
    const refunded = Math.max(0, r?.refund ?? 0);
    if (refunded > 0) await credit(tx, l.sellerId, refunded, "refund", `Kaldırılan ilanın kullanılmayan öne çıkarma bedeli: ${l.title.slice(0, 60)}`, listingId);
    return { ok: true, refunded, sellerId: l.sellerId, title: l.title };
  });
  if (!out.ok) return out;
  await notifyUser(
    out.sellerId,
    `“${out.title}” ilanın kullanım kurallarına aykırı bulunduğu için yayından kaldırıldı${reason ? `: ${reason.slice(0, 160)}` : ""}.${out.refunded ? ` Kullanılmayan öne çıkarma bedeli ${formatPrice(out.refunded)} bakiyene iade edildi.` : ""}`,
    "/ikinci-el/panel",
  );
  return { ok: true, refunded: out.refunded };
}

/** Yönetim: bekleyen bakiye yükleme talepleri. */
export async function pendingTopups() {
  return rows<{ id: number; userId: string; user: string; amount: number; bonus: number; reference: string; createdAt: string }>(sql`
    SELECT t.id, t.user_id AS "userId", coalesce('@' || u.handle, u.email) AS user, t.amount, t.bonus, t.reference, t.created_at::text AS "createdAt"
    FROM market_topups t JOIN users u ON u.id = t.user_id
    WHERE t.status = 'pending' ORDER BY t.created_at ASC LIMIT 100`);
}

/** Yönetim: kuponlar. */
export async function listCoupons() {
  return rows<{ id: number; code: string; kind: string; value: number; maxUses: number; uses: number; expiresAt: string | null; firstOrderOnly: boolean }>(sql`
    SELECT id, code, kind, value, max_uses AS "maxUses", used_count AS uses, expires_at::text AS "expiresAt", first_order_only AS "firstOrderOnly"
    FROM market_coupons ORDER BY created_at DESC LIMIT 50`);
}
