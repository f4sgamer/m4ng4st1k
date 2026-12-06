"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import * as s from "@/db/schema";
import {
  allow, checkPassword, cleanEmail, clientIp, currentUser, endAllSessions, endSession, hashPassword, makeToken, markVerified, passwordProblem, safeBack, startSession, useToken as takeToken,
} from "@/lib/auth";
import { SITE_URL } from "@/lib/config";
import { flushMail, mailReady, queueMail } from "@/lib/mail";

export type FormState = { error?: string; ok?: string; email?: string };
const SLOW = "Çok fazla deneme yapıldı. 15 dakika sonra tekrar dene.";
const text = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };
const send = () => { void flushMail().catch((e) => console.error("E-posta gönderilemedi", e)); };

async function mailVerify(userId: string, email: string) {
  if (!mailReady()) return;
  const t = await makeToken(userId, "verify", 24 * 60);
  await queueMail(email, "Mangastik e-posta doğrulama", `Merhaba,\n\nFiyat alarmlarının bu adrese gelmesi için adresini doğrula:\n${SITE_URL}/dogrula?t=${t}\n\nBağlantı 24 saat geçerli. Bu hesabı sen açmadıysan bu iletiyi yok say.\n\nMangastik`);
  send();
}

export async function register(_: FormState, f: FormData): Promise<FormState> {
  const email = cleanEmail(f.get("email")), pw = text(f, "parola");
  const keep = { email: text(f, "email").slice(0, 254) };
  if (!email) return { ...keep, error: "Geçerli bir e-posta adresi yaz." };
  const bad = passwordProblem(pw);
  if (bad) return { ...keep, error: bad };
  if (f.get("onay") !== "1") return { ...keep, error: "Devam etmek için aydınlatma metnini okuduğunu işaretle." };
  if (!allow(`kayit:${await clientIp()}`, 8, 60)) return { ...keep, error: SLOW };
  const hash = await hashPassword(pw);
  const [u] = await (await getDb()).insert(s.users).values({ email, passwordHash: hash }).onConflictDoNothing().returning({ id: s.users.id });
  if (!u) return { ...keep, error: "Bu e-posta ile bir hesap var. Giriş yapmayı dene." };
  await mailVerify(u.id, email);
  await startSession(u.id);
  revalidatePath("/", "layout");
  redirect(safeBack(f.get("don")));
}

export async function login(_: FormState, f: FormData): Promise<FormState> {
  const email = cleanEmail(f.get("email")), pw = text(f, "parola");
  const keep = { email: text(f, "email").slice(0, 254) };
  const wrong = { ...keep, error: "E-posta veya parola yanlış." };
  if (!email || !pw || pw.length > 200) return wrong;
  const ip = await clientIp();
  if (!allow(`giris:${ip}`, 40, 15) || !allow(`giris:${ip}:${email}`, 8, 15) || !allow(`giris:${email}`, 60, 15)) return { ...keep, error: SLOW };
  const [u] = await (await getDb()).select().from(s.users).where(eq(s.users.email, email));
  if (!(await checkPassword(pw, u?.passwordHash ?? null))) return wrong;
  await startSession(u.id);
  revalidatePath("/", "layout");
  redirect(safeBack(f.get("don")));
}

export async function logout() {
  await endSession();
  revalidatePath("/", "layout");
  redirect("/");
}

export async function askReset(_: FormState, f: FormData): Promise<FormState> {
  const email = cleanEmail(f.get("email"));
  const ok = { ok: "Bu adresle bir hesap varsa parola yenileme bağlantısı gönderildi. Gelen kutunu ve istenmeyen klasörünü kontrol et." };
  if (!email) return { error: "Geçerli bir e-posta adresi yaz." };
  if (!allow(`sifre:${await clientIp()}`, 10, 60)) return { error: SLOW };
  if (!allow(`sifre:${email}`, 3, 60)) return ok;
  const [u] = await (await getDb()).select({ id: s.users.id }).from(s.users).where(eq(s.users.email, email));
  if (u && mailReady()) {
    const t = await makeToken(u.id, "reset", 60);
    await queueMail(email, "Mangastik parola yenileme", `Merhaba,\n\nYeni parola belirlemek için:\n${SITE_URL}/sifre?t=${t}\n\nBağlantı 1 saat geçerli ve bir kez kullanılır. Bunu sen istemediysen bu iletiyi yok say.\n\nMangastik`);
    send();
  }
  return ok;
}

export async function doReset(_: FormState, f: FormData): Promise<FormState> {
  const pw = text(f, "parola"), bad = passwordProblem(pw);
  if (bad) return { error: bad };
  if (!allow(`yenile:${await clientIp()}`, 20, 60)) return { error: SLOW };
  const hash = await hashPassword(pw);
  const userId = await takeToken(text(f, "t"), "reset");
  if (!userId) return { error: "Bağlantının süresi dolmuş veya daha önce kullanılmış. Yeni bağlantı iste." };
  await (await getDb()).update(s.users).set({ passwordHash: hash }).where(eq(s.users.id, userId));
  await markVerified(userId); // Bağlantı bu adrese geldiği için adres de doğrulanmış olur.
  await endAllSessions(userId);
  await startSession(userId);
  revalidatePath("/", "layout");
  redirect("/hesap");
}

export async function verifyEmail(_: FormState, f: FormData): Promise<FormState> {
  const userId = await takeToken(text(f, "t"), "verify");
  if (!userId) return { error: "Bağlantının süresi dolmuş veya daha önce kullanılmış." };
  await markVerified(userId);
  revalidatePath("/", "layout");
  return { ok: "Adresin doğrulandı. Fiyat alarmların artık e-postayla da gelecek." };
}

export async function resendVerify(_: FormState): Promise<FormState> {
  const u = await currentUser();
  if (!u) return { error: "Oturumun kapanmış. Yeniden giriş yap." };
  if (u.verified) return { ok: "Adresin zaten doğrulanmış." };
  if (!allow(`dogrula:${u.id}`, 3, 60)) return { error: SLOW };
  await mailVerify(u.id, u.email);
  return { ok: "Doğrulama e-postası gönderildi." };
}

export async function changePassword(_: FormState, f: FormData): Promise<FormState> {
  const u = await currentUser();
  if (!u) return { error: "Oturumun kapanmış. Yeniden giriş yap." };
  const bad = passwordProblem(f.get("yeni"));
  if (bad) return { error: bad };
  if (!allow(`parola:${u.id}`, 8, 15)) return { error: SLOW };
  const db = await getDb();
  const [row] = await db.select({ h: s.users.passwordHash }).from(s.users).where(eq(s.users.id, u.id));
  if (!(await checkPassword(text(f, "parola"), row?.h ?? null))) return { error: "Şu anki parolan yanlış." };
  await db.update(s.users).set({ passwordHash: await hashPassword(text(f, "yeni")) }).where(eq(s.users.id, u.id));
  await endAllSessions(u.id);
  await startSession(u.id);
  return { ok: "Parolan değişti. Diğer cihazlardaki oturumlar kapatıldı." };
}

export async function updateProfile(_: FormState, f: FormData): Promise<FormState> {
  const u = await currentUser();
  if (!u) return { error: "Oturumun kapanmış. Yeniden giriş yap." };
  if (!allow(`profil:${u.id}`, 30, 15)) return { error: SLOW };
  const rawHandle = text(f, "handle").trim().toLowerCase();
  const shelfPublic = f.get("acik") === "1";
  const wishlistDigest = f.get("ozet") === "1";
  let handle: string | null = null;
  if (rawHandle) {
    if (!/^[a-z0-9_-]{3,24}$/.test(rawHandle)) {
      return { error: "Kullanıcı adı 3–24 karakter, yalnızca küçük harf, rakam, - ve _ olabilir." };
    }
    handle = rawHandle;
  }
  if (shelfPublic && !handle) return { error: "Rafını herkese açmak için önce bir kullanıcı adı belirle." };
  const db = await getDb();
  if (handle) {
    const taken = await rows<{ id: string }>(sql`SELECT id FROM users WHERE handle = ${handle} AND id <> ${u.id}`);
    if (taken.length) return { error: "Bu kullanıcı adı zaten alınmış." };
  }
  await db.update(s.users).set({ handle, shelfPublic, wishlistDigest }).where(eq(s.users.id, u.id));
  revalidatePath("/", "layout");
  return { ok: shelfPublic && handle ? `Kaydedildi. Rafın /raf/${handle} adresinde yayında.` : "Profil ayarların kaydedildi." };
}

export async function deleteAccount(_: FormState, f: FormData): Promise<FormState> {
  const u = await currentUser();
  if (!u) return { error: "Oturumun kapanmış. Yeniden giriş yap." };
  if (!allow(`parola:${u.id}`, 8, 15)) return { error: SLOW };
  const db = await getDb();
  const [row] = await db.select({ h: s.users.passwordHash }).from(s.users).where(eq(s.users.id, u.id));
  if (!(await checkPassword(text(f, "parola"), row?.h ?? null))) return { error: "Parolan yanlış." };
  if (u.role === "admin" && (await rows(sql`SELECT 1 FROM users WHERE role = 'admin' AND id <> ${u.id}`)).length === 0) return { error: "Tek yönetici hesabı silinemez." };
  await db.delete(s.mailOutbox).where(and(eq(s.mailOutbox.recipient, u.email)));
  await db.update(s.matchCandidates).set({ reviewedBy: null }).where(eq(s.matchCandidates.reviewedBy, u.id));
  await endSession();
  await db.delete(s.users).where(eq(s.users.id, u.id));
  revalidatePath("/", "layout");
  redirect("/");
}

/** Kitaplığım sayfasından tek adımda rafı herkese açma (kullanıcı adı yoksa birlikte alınır). */
export async function publishShelf(_: FormState, f: FormData): Promise<FormState> {
  const u = await currentUser();
  if (!u) return { error: "Oturumun kapanmış. Yeniden giriş yap." };
  if (!allow(`profil:${u.id}`, 30, 15)) return { error: SLOW };
  const handle = (u.handle ?? text(f, "handle")).trim().toLowerCase();
  if (!/^[a-z0-9_-]{3,24}$/.test(handle)) {
    return { error: "Kullanıcı adı 3–24 karakter, yalnızca küçük harf, rakam, - ve _ olabilir." };
  }
  if (!u.handle) {
    const taken = await rows<{ id: string }>(sql`SELECT id FROM users WHERE handle = ${handle} AND id <> ${u.id}`);
    if (taken.length) return { error: "Bu kullanıcı adı zaten alınmış, başka bir tane dene." };
  }
  const db = await getDb();
  await db.update(s.users).set({ handle, shelfPublic: true }).where(eq(s.users.id, u.id));
  revalidatePath("/", "layout");
  return { ok: `Rafın yayında: /raf/${handle}` };
}
