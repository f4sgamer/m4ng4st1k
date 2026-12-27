"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import * as s from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { normalizeAdSlot, normalizeAdsenseClient } from "@/lib/ads";
import { isbn10ToIsbn13, parseAmazonImportLine, validateAffiliateTemplate } from "@/lib/affiliate";
import { resolveAmznShortUrl } from "@/lib/affiliate-server";
import { getAiConfig, normalizeProvider, resolveEnvApiKey, validateCustomBaseUrl } from "@/lib/ai-config";
import { listLiveProviderModels, testAiConnection, type LiveModelItem } from "@/lib/ai-providers";
import {
  createDedicatedPageForListing,
  getAiSettings,
  isSafeApiBaseUrl,
  runAiAutoMatcher,
  undoAiMatchLog,
  type AiProvider,
} from "@/ingest/ai-matcher";
import { matchAll } from "@/ingest/run";
import { slugify } from "@/lib/text";
import { isFairKind, todayTr } from "@/lib/fairs";
import { isSeasonKey, SEASON_KEYS } from "@/lib/season";
import { SEASON_PREVIEW_COOKIE } from "@/lib/season-server";
import { runMarketSweep } from "@/lib/market-jobs";
import { resolveDispute } from "@/lib/market-orders";
import { adminGrantBalance, adminRemoveListing, createCoupon, decideTopup } from "@/lib/market-revenue";
import { closeReports } from "@/lib/market-social";

export type Result = { error?: string; ok?: string };
const str = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v.trim() : ""; };
const num = (f: FormData, k: string) => { const n = Number(str(f, k)); return Number.isInteger(n) && n > 0 && n < 2 ** 31 ? n : null; };
/** Boş: null, geçersiz: undefined */
const kurus = (v: string) => {
  if (!v) return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 100_000 ? Math.round(n * 100) : undefined;
};

export async function saveStore(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const id = num(f, "id"), fee = kurus(str(f, "kargo")), free = kurus(str(f, "bedava")), tpl = str(f, "sablon"), sec = Number(str(f, "aralik"));
  if (!id || fee === undefined || free === undefined) return { error: "Kargo tutarları geçersiz." };
  const tplErr = validateAffiliateTemplate(tpl, { allowFixedUrl: false });
  if (tplErr) return { error: tplErr };
  if (!Number.isFinite(sec) || sec < 5 || sec > 300) return { error: "İstek aralığı 5 ile 300 saniye arasında olmalı." };
  await (await getDb()).update(s.stores).set({ active: f.get("acik") === "1", shippingFee: fee, freeShippingThreshold: free, affiliateTemplate: tpl || null, minRequestIntervalMs: Math.round(sec * 1000) }).where(eq(s.stores.id, id));
  revalidatePath("/yonetim", "layout");
  return { ok: "Kaydedildi." };
}

async function link(listingId: number, volumeId: number, by: string): Promise<Result> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [v] = await tx.select({ id: s.volumes.id }).from(s.volumes).where(eq(s.volumes.id, volumeId));
    if (!v) return { error: "Cilt bulunamadı." };
    const [l] = await tx.update(s.listings).set({ volumeId, matchStatus: "approved", matchScore: 1 }).where(and(eq(s.listings.id, listingId), eq(s.listings.matchStatus, "pending"))).returning({ id: s.listings.id });
    if (!l) return { error: "Bu ürün daha önce işlenmiş." };
    const when = { reviewedBy: by, reviewedAt: new Date() };
    await tx.update(s.matchCandidates).set({ status: "rejected", ...when }).where(eq(s.matchCandidates.listingId, listingId));
    await tx.update(s.matchCandidates).set({ status: "approved", ...when }).where(and(eq(s.matchCandidates.listingId, listingId), eq(s.matchCandidates.volumeId, volumeId)));
    return { ok: "Eşleştirildi." };
  });
}

export async function approve(_: Result, f: FormData): Promise<Result> {
  const u = await requireAdmin();
  const l = num(f, "ilan"), v = num(f, "cilt");
  if (!l || !v) return { error: "Geçersiz seçim." };
  const r = await link(l, v, u.id);
  revalidatePath("/yonetim", "layout");
  return r;
}
export async function approveBySlug(_: Result, f: FormData): Promise<Result> {
  const u = await requireAdmin();
  const l = num(f, "ilan"), slug = str(f, "adres").replace(/^.*\/manga\//, "").replace(/[?#].*$/, "");
  const [v] = slug ? await (await getDb()).select({ id: s.volumes.id }).from(s.volumes).where(eq(s.volumes.slug, slug)) : [];
  if (!l || !v) return { error: "Bu adreste cilt yok. Cildin sayfa adresini yapıştır." };
  const r = await link(l, v.id, u.id);
  revalidatePath("/yonetim", "layout");
  return r;
}
export async function reject(_: Result, f: FormData): Promise<Result> {
  const u = await requireAdmin();
  const l = num(f, "ilan");
  if (!l) return { error: "Geçersiz seçim." };
  const db = await getDb();
  await db.update(s.listings).set({ matchStatus: "rejected" }).where(and(eq(s.listings.id, l), eq(s.listings.matchStatus, "pending")));
  await db.update(s.matchCandidates).set({ status: "rejected", reviewedBy: u.id, reviewedAt: new Date() }).where(eq(s.matchCandidates.listingId, l));
  revalidatePath("/yonetim", "layout");
  return { ok: "Reddedildi." };
}

/** Listeden seçilen ürünlere toplu işlem. Seçim "ilan:cilt" biçiminde gelir; cilt, ekranda görünen öneridir. */
export async function bulkMatches(_: Result, f: FormData): Promise<Result> {
  const u = await requireAdmin();
  const op = str(f, "islem");
  const picks = f.getAll("secim").slice(0, 100).flatMap((x) => {
    const m = /^(\d{1,9}):(\d{0,9})$/.exec(String(x));
    return m ? [{ l: Number(m[1]), v: Number(m[2]) || null }] : [];
  });
  if (!picks.length) return { error: "Önce ürün seç." };
  let done = 0, verb = "";
  if (op === "bagla") {
    verb = "bağlandı";
    for (const p of picks) if (p.v && (await link(p.l, p.v, u.id)).ok) done++;
  } else if (op === "sayfa") {
    verb = "için sayfa açıldı";
    for (const p of picks) if (!(await createDedicatedPageForListing(p.l)).error) done++;
  } else if (op === "gizle") {
    verb = "gizlendi";
    const db = await getDb();
    const hit = (await db.update(s.listings).set({ matchStatus: "rejected" })
      .where(and(inArray(s.listings.id, picks.map((p) => p.l)), eq(s.listings.matchStatus, "pending"))).returning({ id: s.listings.id })).map((h) => h.id);
    done = hit.length;
    if (done) await db.update(s.matchCandidates).set({ status: "rejected", reviewedBy: u.id, reviewedAt: new Date() }).where(inArray(s.matchCandidates.listingId, hit));
  } else return { error: "Geçersiz işlem." };
  revalidatePath("/", "layout");
  const left = picks.length - done;
  return done ? { ok: `${done} ürün ${verb}${left ? `, ${left} ürün atlandı` : ""}.` } : { error: "Seçilen ürünlerin hiçbiri işlenemedi." };
}

export async function setPublisher(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const id = num(f, "id"), on = f.get("acik") === "1";
  if (!id) return { error: "Geçersiz seçim." };
  await (await getDb()).update(s.publishers).set({ allowed: on, decidedByAdmin: true }).where(eq(s.publishers.id, id));
  if (on) await matchAll();
  revalidatePath("/", "layout");
  return { ok: on ? "Açıldı, bekleyen ürünleri eşleştirildi." : "Kapatıldı." };
}
export async function addPublisher(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const name = str(f, "ad").slice(0, 80), slug = slugify(name);
  if (name.length < 2 || !slug) return { error: "Yayınevi adını yaz." };
  const [p] = await (await getDb()).insert(s.publishers).values({ name, slug, allowed: true, decidedByAdmin: true }).onConflictDoNothing().returning({ id: s.publishers.id });
  revalidatePath("/yonetim", "layout");
  return p ? { ok: "Eklendi." } : { error: "Bu yayınevi zaten listede." };
}

export async function saveSeries(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const id = num(f, "id"), text = str(f, "ozet").slice(0, 1200);
  const st = str(f, "durum");
  const jpSt = str(f, "jp_durum");
  const jpVolRaw = str(f, "jp_cilt"), animeVolRaw = str(f, "anime_cilt");
  const jpVolumes = jpVolRaw ? num(f, "jp_cilt") : null;
  const animeResumeVolume = animeVolRaw ? num(f, "anime_cilt") : null;
  const animeNote = str(f, "anime_not").slice(0, 1200) || null;
  if (!id || !["ongoing", "completed", "hiatus"].includes(st)) return { error: "Geçersiz seçim." };
  if (jpSt && !["ongoing", "completed", "hiatus"].includes(jpSt)) return { error: "Japonya durumu geçersiz." };
  if (jpVolRaw && (!jpVolumes || jpVolumes > 500)) return { error: "Japonya cilt sayısı geçersiz." };
  if (animeVolRaw && (!animeResumeVolume || animeResumeVolume > 500)) return { error: "Anime devam cildi geçersiz." };
  await (await getDb()).update(s.series).set({
    description: text || null,
    shelf: str(f, "raf").slice(0, 40) || "Diğer",
    status: st as "ongoing",
    jpStatus: (jpSt || null) as "ongoing" | null,
    jpVolumes,
    animeNote,
    animeResumeVolume,
    editedByAdmin: true,
  }).where(inArray(s.series.id, [id]));
  revalidatePath("/", "layout");
  return { ok: "Kaydedildi." };
}

export async function addSponsored(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const storeId = num(f, "magaza"), placement = str(f, "alan") || "all";
  const startStr = str(f, "basla"), endStr = str(f, "bitis");
  if (!storeId || !["home", "volume", "all"].includes(placement)) return { error: "Geçersiz mağaza veya alan." };
  const startsAt = startStr ? new Date(`${startStr}T00:00:00+03:00`) : new Date();
  const endsAt = endStr ? new Date(`${endStr}T23:59:59+03:00`) : new Date(Date.now() + 30 * 86_400_000);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) return { error: "Tarih aralığı geçersiz." };
  await (await getDb()).insert(s.sponsoredSlots).values({ storeId, placement, startsAt, endsAt, active: true });
  revalidatePath("/", "layout");
  return { ok: "Sponsorlu alan eklendi." };
}

export async function deleteSponsored(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const id = num(f, "id");
  if (!id) return { error: "Geçersiz kayıt." };
  await (await getDb()).delete(s.sponsoredSlots).where(eq(s.sponsoredSlots.id, id));
  revalidatePath("/", "layout");
  return { ok: "Kaldırıldı." };
}

/* ---------------- İkinci el pazaryeri yönetimi ---------------- */

function revalidateMarket() {
  revalidatePath("/ikinci-el", "layout");
  revalidatePath("/yonetim/ikinci-el");
  revalidatePath("/");
}

export async function removeMarketListing(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const id = num(f, "id");
  if (!id) return { error: "Geçersiz ilan." };
  const r = await adminRemoveListing(id, str(f, "reason"));
  if (!r.ok) return { error: r.error };
  revalidateMarket();
  return { ok: `İlan kaldırıldı${r.refunded ? `; ${(r.refunded / 100).toFixed(2)} TL öne çıkarma iadesi yapıldı` : ""}.` };
}

export async function resolveMarketDispute(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const id = num(f, "id");
  const decision = str(f, "decision");
  if (!id || (decision !== "buyer_refund" && decision !== "seller_release")) return { error: "Geçersiz istek." };
  const r = await resolveDispute(id, decision, str(f, "note"));
  if (!r.ok) return { error: r.error };
  revalidateMarket();
  return { ok: decision === "buyer_refund" ? "Alıcıya güvence dahil %100 iade edildi." : "Ödeme satıcıya serbest bırakıldı." };
}

export async function decideMarketTopup(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const id = num(f, "id");
  if (!id) return { error: "Geçersiz talep." };
  const r = await decideTopup(id, str(f, "approve") === "1", str(f, "note"));
  if (!r.ok) return { error: r.error };
  revalidatePath("/yonetim/ikinci-el");
  return { ok: str(f, "approve") === "1" ? "Onaylandı, bakiye tanımlandı." : "Reddedildi." };
}

export async function closeMarketReports(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const id = num(f, "id");
  const action = str(f, "action");
  if (!id || (action !== "keep" && action !== "remove")) return { error: "Geçersiz istek." };
  const r = await closeReports(id, action);
  if (!r.ok) return { error: r.error };
  revalidateMarket();
  return { ok: action === "remove" ? "İlan kaldırıldı." : "Şikayet kapatıldı, ilan yayında." };
}

export async function createMarketCoupon(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const kind = str(f, "kind");
  const raw = Number(str(f, "value").replace(",", "."));
  const value = kind === "bakiye" ? Math.round(raw * 100) : Math.round(raw);
  const r = await createCoupon({
    code: str(f, "code"), kind, value, maxUses: num(f, "maxUses") ?? 100, days: num(f, "days"), firstOrderOnly: f.get("firstOrderOnly") === "on",
  });
  if (!r.ok) return { error: r.error };
  revalidatePath("/yonetim/ikinci-el");
  return { ok: "Kupon oluşturuldu." };
}

export async function grantMarketBalance(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const who = str(f, "user").replace(/^@/, "");
  const amount = Math.round(Number(str(f, "amount").replace(",", ".")) * 100);
  const [u] = await rows<{ id: string }>(sql`SELECT id FROM users WHERE handle = ${who} OR lower(email) = lower(${who}) LIMIT 1`);
  if (!u) return { error: "Kullanıcı bulunamadı (kullanıcı adı veya e-posta)." };
  const r = await adminGrantBalance(u.id, amount, str(f, "note"));
  if (!r.ok) return { error: r.error };
  revalidatePath("/yonetim/ikinci-el");
  return { ok: "Bakiye tanımlandı." };
}

export async function runMarketSweepNow(_: Result, _f: FormData): Promise<Result> {
  await requireAdmin();
  const r = await runMarketSweep();
  revalidateMarket();
  return { ok: `Bakım çalıştı: ${JSON.stringify(r)}` };
}

export async function saveAffiliatePartner(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const id = num(f, "id");
  if (!id) return { error: "Geçersiz ortaklık kaydı." };

  const trackingTag = str(f, "kod").slice(0, 80);
  if (trackingTag && !/^[A-Za-z0-9._-]{2,80}$/.test(trackingTag)) {
    return { error: "Takip kodu yalnızca harf, rakam, tire (-), alt çizgi (_) ve nokta (.) içerebilir." };
  }

  const tpl = str(f, "sablon");
  const tplErr = validateAffiliateTemplate(tpl, { allowFixedUrl: true });
  if (tplErr) return { error: tplErr };

  const badge = str(f, "etiket").slice(0, 80);
  const active = f.get("acik") === "1";
  const directLink = f.get("dogrudan") === "1";

  await (await getDb())
    .update(s.affiliatePartners)
    .set({
      active,
      directLink,
      trackingTag: trackingTag || null,
      affiliateTemplate: tpl || null,
      badge: badge || null,
      updatedAt: new Date(),
    })
    .where(eq(s.affiliatePartners.id, id));

  revalidatePath("/", "layout");
  revalidatePath("/yonetim", "layout");
  return { ok: "Ortaklık ayarları kaydedildi ve canlıya yansıdı." };
}

export async function saveAdSettings(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const enabled = f.get("etkin") === "1";
  const rawClient = str(f, "istemci");
  const adsenseClient = rawClient ? normalizeAdsenseClient(rawClient) : null;
  if (rawClient && !adsenseClient) {
    return { error: "Yayıncı kimliği ca-pub-1234567890123456 biçiminde olmalı." };
  }

  const slotChecks = [
    ["Ana sayfa slotu", str(f, "slot_home")],
    ["Haberler slotu", str(f, "slot_news")],
    ["Katalog slotu", str(f, "slot_catalog")],
  ] as const;
  for (const [label, val] of slotChecks) {
    if (val && !normalizeAdSlot(val)) {
      return { error: `${label} yalnızca rakamlardan oluşmalı (6–20 hane).` };
    }
  }

  const slotHome = normalizeAdSlot(str(f, "slot_home"));
  const slotNews = normalizeAdSlot(str(f, "slot_news"));
  const slotCatalog = normalizeAdSlot(str(f, "slot_catalog"));
  const adsTxtExtra = str(f, "ads_txt").slice(0, 1000) || null;

  const db = await getDb();
  await db
    .insert(s.adSettings)
    .values({
      id: 1,
      enabled,
      adsenseClient,
      slotHome,
      slotNews,
      slotCatalog,
      adsTxtExtra,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: s.adSettings.id,
      set: {
        enabled,
        adsenseClient,
        slotHome,
        slotNews,
        slotCatalog,
        adsTxtExtra,
        updatedAt: new Date(),
      },
    });

  revalidatePath("/", "layout");
  revalidatePath("/ads.txt");
  revalidatePath("/yonetim/ortaklik");
  return { ok: "Reklam ayarları ve ads.txt güncellendi." };
}

export async function runAiNow(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const limitRaw = num(f, "adet");
  const res = await runAiAutoMatcher({
    trigger: "manual",
    maxItems: limitRaw ? Math.min(200, limitRaw) : undefined,
    forceRetrySkipped: true,
  });
  revalidatePath("/", "layout");
  revalidatePath("/yonetim", "layout");
  return { ok: res.summary };
}

export async function createPageFromListing(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const l = num(f, "ilan");
  if (!l) return { error: "Geçersiz ürün seçimi." };
  const res = await createDedicatedPageForListing(l);
  revalidatePath("/", "layout");
  revalidatePath("/yonetim", "layout");
  return res.error ? { error: res.error } : { ok: res.ok ?? "Yeni sayfa açıldı." };
}

export async function undoAiAction(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const id = num(f, "log");
  if (!id) return { error: "Geçersiz kayıt." };
  const res = await undoAiMatchLog(id);
  revalidatePath("/", "layout");
  revalidatePath("/yonetim", "layout");
  return res;
}

export async function saveAiSettings(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const current = await getAiSettings();
  const autoEnabled = f.get("oto") === "1";
  const autoCreatePages = f.get("sayfa_ac") === "1";
  const autoRejectNonManga = f.get("gizle") === "1";
  const rawProvider = str(f, "saglayici") || current.provider;
  const provider: AiProvider =
    rawProvider === "builtin" || rawProvider === "gemini" || rawProvider === "openai" ? rawProvider : "auto";

  const hasAdvancedFields = f.has("saglayici") || f.has("anahtar") || f.has("model") || f.has("url");
  let apiKey = current.apiKey;
  let model = current.model;
  let apiBaseUrl = current.apiBaseUrl;
  let minConfidence = current.minConfidence;
  let batchLimit = current.batchLimit;

  if (hasAdvancedFields) {
    const clearKey = f.get("anahtar_sil") === "1";
    const newKey = str(f, "anahtar").slice(0, 200);
    if (clearKey) apiKey = null;
    else if (newKey) apiKey = newKey;

    const newModel = str(f, "model").slice(0, 80);
    model = newModel || null;

    const newUrl = str(f, "url").slice(0, 200);
    if (newUrl && !isSafeApiBaseUrl(newUrl)) {
      return { error: "API adresi https:// ile başlamalı (veya yerel localhost olmalı)." };
    }
    apiBaseUrl = newUrl || null;

    const confPct = Number(str(f, "guven"));
    if (Number.isFinite(confPct) && confPct >= 60 && confPct <= 99) {
      minConfidence = Number((confPct / 100).toFixed(2));
    }
    const batch = Number(str(f, "toplu"));
    if (Number.isInteger(batch) && batch >= 10 && batch <= 200) {
      batchLimit = batch;
    }
  }

  const db = await getDb();
  await db
    .insert(s.aiSettings)
    .values({
      id: 1,
      autoEnabled,
      autoCreatePages,
      autoRejectNonManga,
      provider,
      model,
      apiKey,
      apiBaseUrl,
      minConfidence,
      batchLimit,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: s.aiSettings.id,
      set: {
        autoEnabled,
        autoCreatePages,
        autoRejectNonManga,
        provider,
        model,
        apiKey,
        apiBaseUrl,
        minConfidence,
        batchLimit,
        updatedAt: new Date(),
      },
    });

  revalidatePath("/yonetim", "layout");
  return { ok: "Yapay zeka otomasyon ayarları kaydedildi." };
}

async function findVolumeForAmazonImport(targetSlug: string | null, targetIsbn: string | null): Promise<{ id: number } | null> {
  if (targetSlug) {
    const [bySlug] = await rows<{ id: number }>(sql`SELECT id FROM volumes WHERE slug = ${targetSlug} LIMIT 1`);
    return bySlug ?? null;
  }
  if (targetIsbn) {
    const [byIsbn] = await rows<{ id: number }>(sql`
      SELECT v.id FROM volumes v
      WHERE v.isbn = ${targetIsbn}
         OR EXISTS (SELECT 1 FROM listings lx WHERE lx.volume_id = v.id AND lx.isbn = ${targetIsbn})
      LIMIT 1
    `);
    return byIsbn ?? null;
  }
  return null;
}

/**
 * Yönetici panelinden toplu `https://amzn.to/...`, `https://www.amazon.com.tr/.../dp/...`
 * veya ASIN listesini ayrıştırır; ISBN-10 kodlarını otomatik ISBN-13'e çevirerek katalogdaki
 * ciltlerle eşleştirip `volumes.amazon_asin` alanına kaydeder.
 */
export async function importAmazonLinks(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const raw = str(f, "linkler");
  if (!raw) return { error: "En az bir Amazon linki veya ASIN yapıştır." };

  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"));
  if (!lines.length) return { error: "İşlenecek geçerli satır bulunamadı." };
  if (lines.length > 100) return { error: "Tek seferde en fazla 100 satır eklenebilir." };

  const parsed = lines.map((line) => parseAmazonImportLine(line)).filter((x): x is NonNullable<typeof x> => x !== null);

  // Kısa linkleri (https://amzn.to/...) 5'li gruplar halinde yalnızca Location başlığıyla çözümle.
  const resolved: { targetSlug: string | null; targetIsbn: string | null; asin: string | null; raw: string }[] = [];
  for (let i = 0; i < parsed.length; i += 5) {
    const chunk = parsed.slice(i, i + 5);
    const out = await Promise.all(
      chunk.map(async (row) => {
        const asin = row.asin ?? (row.shortUrl ? await resolveAmznShortUrl(row.shortUrl) : null);
        return { targetSlug: row.targetSlug, targetIsbn: row.targetIsbn, asin, raw: row.raw };
      }),
    );
    resolved.push(...out);
  }

  const db = await getDb();
  let matched = 0;
  const misses: string[] = [];

  for (const row of resolved) {
    if (!row.asin) {
      misses.push(`ASIN çözülemedi: ${row.raw.slice(0, 48)}`);
      continue;
    }
    const autoIsbn = !row.targetSlug && !row.targetIsbn ? isbn10ToIsbn13(row.asin) : null;
    const isbnToLookup = row.targetIsbn ?? autoIsbn;
    if (!row.targetSlug && !isbnToLookup) {
      misses.push(`${row.asin} (ISBN-10 değil; başına cilt slug'ı veya ISBN-13 ekle)`);
      continue;
    }
    const vol = await findVolumeForAmazonImport(row.targetSlug, isbnToLookup);
    if (!vol) {
      misses.push(`${row.asin} (${row.targetSlug ?? isbnToLookup} katalogda yok)`);
      continue;
    }
    await db.update(s.volumes).set({ amazonAsin: row.asin }).where(eq(s.volumes.id, vol.id));
    matched++;
  }

  if (matched > 0) {
    revalidatePath("/", "layout");
    revalidatePath("/yonetim/ortaklik");
  }

  const missPreview = misses.slice(0, 3).join("; ") + (misses.length > 3 ? ` (+${misses.length - 3} daha)` : "");
  if (matched === 0) {
    return { error: `Hiçbir satır eşleştirilemedi. ${missPreview}` };
  }
  if (misses.length > 0) {
    return { ok: `${matched} cilt güncellendi, ${misses.length} satır atlandı (${missPreview}).` };
  }
  return { ok: `${matched} manga cildine doğrudan Amazon.com.tr ürün bağlantısı kaydedildi ve canlıya yansıdı.` };
}

export async function clearAmazonAsin(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const id = num(f, "id");
  if (!id) return { error: "Geçersiz cilt kaydı." };
  await (await getDb()).update(s.volumes).set({ amazonAsin: null }).where(eq(s.volumes.id, id));
  revalidatePath("/", "layout");
  revalidatePath("/yonetim/ortaklik");
  return { ok: "Doğrudan Amazon ürün linki kaldırıldı (arama linkine dönüldü)." };
}

export async function saveAssistantSettings(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const enabled = f.get("etkin") === "1";
  const provider = normalizeProvider(str(f, "saglayici"));
  const rawApiKey = str(f, "api_key").slice(0, 300);
  const clearKey = f.get("anahtari_sil") === "1";
  const model = str(f, "model").slice(0, 120) || null;
  const rawBaseUrl = str(f, "base_url").slice(0, 240);
  const webSearch = f.get("web_arama") === "1";
  const dailyLimitRaw = Number(str(f, "gunluk_limit"));

  if (rawApiKey && /\s/.test(rawApiKey)) {
    return { error: "API anahtarı boşluk veya satır sonu içeremez." };
  }
  if (!Number.isInteger(dailyLimitRaw) || dailyLimitRaw < 5 || dailyLimitRaw > 500) {
    return { error: "IP başına günlük limit 5 ile 500 arasında bir tam sayı olmalı." };
  }

  let baseUrl: string | null = null;
  if (provider === "custom" || rawBaseUrl) {
    const check = validateCustomBaseUrl(rawBaseUrl);
    if (check.error) return { error: check.error };
    if (provider === "custom" && !check.url) {
      return { error: "Özel sağlayıcı için Base URL zorunludur (örn. https://api.deepseek.com/v1)." };
    }
    baseUrl = check.url;
  }

  const db = await getDb();
  const [existing] = await db
    .select({ apiKey: s.assistantSettings.apiKey })
    .from(s.assistantSettings)
    .where(eq(s.assistantSettings.id, 1));
  const nextApiKey = clearKey ? null : rawApiKey || existing?.apiKey || null;

  await db
    .insert(s.assistantSettings)
    .values({
      id: 1,
      enabled,
      provider,
      apiKey: nextApiKey,
      model,
      baseUrl: provider === "custom" ? baseUrl : null,
      webSearch,
      dailyLimitPerIp: dailyLimitRaw,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: s.assistantSettings.id,
      set: {
        enabled,
        provider,
        apiKey: nextApiKey,
        model,
        baseUrl: provider === "custom" ? baseUrl : null,
        webSearch,
        dailyLimitPerIp: dailyLimitRaw,
        updatedAt: new Date(),
      },
    });

  revalidatePath("/yonetim/asistan");
  revalidatePath("/yonetim");
  revalidatePath("/oneri-asistani");
  return { ok: "Yapay zeka Öneri Asistanı ayarları kaydedildi." };
}

export async function testAssistantSettings(_: Result, _f: FormData): Promise<Result> {
  await requireAdmin();
  const cfg = await getAiConfig();
  if (!cfg.configured) {
    return { error: "Önce etkin bir AI sağlayıcısı ve API anahtarı kaydedin (veya sunucu env dosyasından tanımlayın)." };
  }
  const res = await testAiConnection(cfg);
  return res.ok ? { ok: res.message } : { error: res.message };
}

export async function listAssistantProviderModels(input: {
  provider: string;
  apiKey?: string;
  baseUrl?: string;
}): Promise<{ ok: boolean; models: LiveModelItem[]; error?: string }> {
  await requireAdmin();
  const provider = normalizeProvider(input.provider);
  const cfg = await getAiConfig();

  let apiKey = input.apiKey?.trim() || null;
  if (apiKey && /\s/.test(apiKey)) {
    return { ok: false, models: [], error: "API anahtarı boşluk içeremez." };
  }
  if (!apiKey) {
    if (cfg.provider === provider && cfg.apiKey) {
      apiKey = cfg.apiKey;
    } else {
      const envProbe = resolveEnvApiKey(provider);
      if (envProbe.detectedProvider === provider && envProbe.key) {
        apiKey = envProbe.key;
      }
    }
  }

  let baseUrl: string | null = null;
  if (provider === "custom") {
    const rawUrl = input.baseUrl?.trim() || cfg.baseUrl || "";
    const check = validateCustomBaseUrl(rawUrl);
    if (check.error) return { ok: false, models: [], error: check.error };
    baseUrl = check.url;
  }

  return listLiveProviderModels({ provider, apiKey, baseUrl });
}

/* ---------- Fuar takvimi ---------- */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const optUrl = (v: string) => (!v ? null : /^https?:\/\/[^\s]+$/i.test(v) && v.length <= 500 ? v : undefined);

export async function saveFair(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const id = num(f, "id");
  const name = str(f, "ad").slice(0, 160), city = str(f, "sehir").slice(0, 60), venue = str(f, "mekan").slice(0, 200);
  const kind = str(f, "tur") || "kitap";
  const start = str(f, "basla") || null, end = str(f, "bitis") || null;
  const website = optUrl(str(f, "site")), sourceUrl = optUrl(str(f, "kaynakUrl"));
  if (!name || !city || !venue) return { error: "Ad, şehir ve mekân zorunlu." };
  if (!isFairKind(kind)) return { error: "Geçersiz fuar türü." };
  if ((start && !DATE_RE.test(start)) || (end && !DATE_RE.test(end))) return { error: "Tarih biçimi geçersiz." };
  if (end && !start) return { error: "Bitiş tarihi için başlangıç tarihi de gerekli." };
  if (start && end && end < start) return { error: "Bitiş tarihi başlangıçtan önce olamaz." };
  if (website === undefined || sourceUrl === undefined) return { error: "Bağlantılar http(s):// ile başlamalı." };

  const values = {
    name, city, venue, kind,
    address: str(f, "adres").slice(0, 300) || null,
    startDate: start, endDate: end ?? start,
    note: str(f, "not").slice(0, 500) || null,
    organizer: str(f, "duzenleyen").slice(0, 160) || null,
    website,
    sourceName: str(f, "kaynak").slice(0, 120) || null,
    sourceUrl,
    verified: f.get("dogrulandi") === "1",
    active: id ? f.get("aktif") === "1" : true,
    updatedAt: new Date(),
  };
  const db = await getDb();
  if (id) {
    await db.update(s.fairs).set(values).where(eq(s.fairs.id, id));
  } else {
    const base = `${slugify(name).slice(0, 70) || "fuar"}${start ? `-${start.slice(0, 4)}` : ""}`;
    let slug = base;
    for (let i = 2; (await rows(sql`SELECT 1 FROM fairs WHERE slug = ${slug}`)).length; i++) slug = `${base}-${i}`;
    await db.insert(s.fairs).values({ ...values, slug });
  }
  revalidatePath("/anime-fuarlari");
  revalidatePath("/yonetim/fuarlar");
  return { ok: id ? "Kaydedildi." : "Fuar eklendi." };
}

export async function deleteFair(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const id = num(f, "id");
  if (!id) return { error: "Geçersiz kayıt." };
  await (await getDb()).delete(s.fairs).where(eq(s.fairs.id, id));
  revalidatePath("/anime-fuarlari");
  revalidatePath("/yonetim/fuarlar");
  return { ok: "Silindi." };
}

/* ---------- Mevsim teması ---------- */

export async function saveSeason(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const mode = str(f, "mod"), untilRaw = str(f, "bitis");
  if (mode !== "auto" && mode !== "off" && !isSeasonKey(mode)) return { error: "Tema seçimi geçersiz." };
  const until = mode === "auto" ? null : untilRaw || null;
  if (until && (!/^\d{4}-\d{2}-\d{2}$/.test(until) || Number.isNaN(Date.parse(until)))) return { error: "Bitiş tarihi geçersiz." };
  if (until && until < todayTr()) return { error: "Bitiş tarihi bugünden önce olamaz." };
  const onlar = new Set(f.getAll("otomatik"));
  const set = {
    mode, until,
    effects: f.get("efekt") === "1",
    disabled: SEASON_KEYS.filter((k) => !onlar.has(k)).join(","),
    updatedAt: new Date(),
  };
  await (await getDb()).insert(s.seasonSettings).values({ id: 1, ...set }).onConflictDoUpdate({ target: s.seasonSettings.id, set });
  (await cookies()).delete(SEASON_PREVIEW_COOKIE);
  revalidatePath("/", "layout");
  return { ok: "Kaydedildi, sitede hemen geçerli." };
}

/** Temayı yalnızca bu yöneticinin tarayıcısında gösterir. */
export async function previewSeason(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const key = str(f, "tema");
  if (!isSeasonKey(key)) return { error: "Tema bulunamadı." };
  (await cookies()).set(SEASON_PREVIEW_COOKIE, key, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 3600 });
  revalidatePath("/", "layout");
  redirect("/");
}

export async function endSeasonPreview() {
  await requireAdmin();
  (await cookies()).delete(SEASON_PREVIEW_COOKIE);
  revalidatePath("/", "layout");
  redirect("/yonetim/tema");
}

/* ---------- İletişim mesajları ---------- */

export async function toggleContact(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const id = num(f, "id");
  if (!id) return { error: "Mesaj bulunamadı." };
  await rows(sql`UPDATE contact_messages SET handled_at = CASE WHEN handled_at IS NULL THEN now() END WHERE id = ${id}`);
  revalidatePath("/yonetim/mesajlar");
  return { ok: "Güncellendi." };
}

export async function deleteContact(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const id = num(f, "id");
  if (!id) return { error: "Mesaj bulunamadı." };
  await rows(sql`DELETE FROM contact_messages WHERE id = ${id}`);
  revalidatePath("/yonetim/mesajlar");
  return { ok: "Silindi." };
}
