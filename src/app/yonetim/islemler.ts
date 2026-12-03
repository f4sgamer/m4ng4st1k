"use server";
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as s from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { matchAll } from "@/ingest/run";
import { saveSecondhandBatch, SECONDHAND_PLATFORMS, type RawSecondhand, type SecondhandPlatform } from "@/ingest/secondhand";
import { slugify } from "@/lib/text";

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
  if (tpl) {
    const test = URL.parse(tpl.replace("{url}", "x"));
    if (!tpl.includes("{url}") || test?.protocol !== "https:" || tpl.length > 500) return { error: "Şablon https ile başlamalı ve {url} içermeli." };
  }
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
  const id = num(f, "id"), text = str(f, "ozet").slice(0, 400);
  const st = str(f, "durum");
  const jpSt = str(f, "jp_durum");
  const jpVolRaw = str(f, "jp_cilt"), animeVolRaw = str(f, "anime_cilt");
  const jpVolumes = jpVolRaw ? num(f, "jp_cilt") : null;
  const animeResumeVolume = animeVolRaw ? num(f, "anime_cilt") : null;
  const animeNote = str(f, "anime_not").slice(0, 240) || null;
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

export async function importSecondhandJson(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const raw = str(f, "json");
  if (!raw) return { error: "JSON verisi yapıştır." };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Geçersiz JSON biçimi." };
  }
  const arr = Array.isArray(parsed) ? parsed : [parsed];
  const valid: RawSecondhand[] = [];
  for (const row of arr.slice(0, 500)) {
    if (!row || typeof row !== "object") continue;
    const o = row as Record<string, unknown>;
    const platformRaw = String(o.platform ?? "diger").toLowerCase();
    const platform: SecondhandPlatform = Object.hasOwn(SECONDHAND_PLATFORMS, platformRaw)
      ? (platformRaw as SecondhandPlatform)
      : "diger";
    const url = String(o.url ?? "").trim();
    const title = String(o.title ?? "").trim();
    const externalId = String(o.externalId ?? url).trim();
    if (!url || !title || !/^https?:\/\//i.test(url)) continue;
    const priceRaw = typeof o.price === "number" ? (o.price < 10_000 ? Math.round(o.price * 100) : Math.round(o.price)) : null;
    valid.push({
      platform,
      externalId,
      url,
      title,
      description: typeof o.description === "string" ? o.description : null,
      price: priceRaw,
      city: typeof o.city === "string" ? o.city : null,
      condition: typeof o.condition === "string" ? o.condition : null,
      imageUrl: typeof o.imageUrl === "string" ? o.imageUrl : null,
    });
  }
  if (!valid.length) return { error: "Geçerli ilan kaydı bulunamadı (url ve title zorunlu)." };
  const r = await saveSecondhandBatch(valid);
  revalidatePath("/ikinci-el");
  revalidatePath("/yonetim/ikinci-el");
  revalidatePath("/");
  return {
    ok: `${r.saved} ilan eklendi (${r.saved - r.unlisted} seriye eşleşti, ${r.unlisted} listelenmemiş, ${r.excluded} elendi).`,
  };
}

export async function addSecondhandManual(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const platformRaw = str(f, "platform").toLowerCase();
  const platform: SecondhandPlatform = Object.hasOwn(SECONDHAND_PLATFORMS, platformRaw)
    ? (platformRaw as SecondhandPlatform)
    : "diger";
  const title = str(f, "baslik");
  const url = str(f, "url");
  const description = str(f, "aciklama") || null;
  const price = kurus(str(f, "fiyat"));
  const city = str(f, "sehir") || null;
  const condition = str(f, "durum") || null;
  if (!title || !/^https?:\/\//i.test(url)) return { error: "Başlık ve geçerli https URL zorunlu." };
  if (price === undefined) return { error: "Fiyat geçersiz." };
  const r = await saveSecondhandBatch([
    { platform, externalId: url, url, title, description, price, city, condition },
  ]);
  revalidatePath("/ikinci-el");
  revalidatePath("/yonetim/ikinci-el");
  revalidatePath("/");
  if (!r.saved) return { error: "İlan reddedildi (yasaklı ifade veya manga ilgisi yok)." };
  return { ok: r.unlisted ? "Listelenmemiş İlanlar kategorisine eklendi." : "Seri ile eşleştirilerek eklendi." };
}

export async function deleteSecondhand(_: Result, f: FormData): Promise<Result> {
  await requireAdmin();
  const id = num(f, "id");
  if (!id) return { error: "Geçersiz kayıt." };
  await (await getDb()).delete(s.secondhandListings).where(eq(s.secondhandListings.id, id));
  revalidatePath("/ikinci-el");
  revalidatePath("/yonetim/ikinci-el");
  revalidatePath("/");
  return { ok: "İlan silindi." };
}
