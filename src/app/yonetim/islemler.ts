"use server";
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as s from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { matchAll } from "@/ingest/run";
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
  if (!id || !["ongoing", "completed", "hiatus"].includes(st)) return { error: "Geçersiz seçim." };
  await (await getDb()).update(s.series).set({ description: text || null, shelf: str(f, "raf").slice(0, 40) || "Diğer", status: st as "ongoing", editedByAdmin: true }).where(inArray(s.series.id, [id]));
  revalidatePath("/", "layout");
  return { ok: "Kaydedildi." };
}
