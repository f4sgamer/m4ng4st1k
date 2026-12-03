import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import * as s from "@/db/schema";

export type User = { id: string; email: string; role: "user" | "admin"; verified: boolean; handle: string | null; shelfPublic: boolean; wishlistDigest: boolean };

const DAYS = 60;
const COOKIE = process.env.NODE_ENV === "production" ? "__Host-oturum" : "oturum";
export const sha = (t: string) => createHash("sha256").update(t).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

/* ---------- Parola ---------- */
const N = 1 << 15;
const derive = (pw: string, salt: Buffer, n: number) => new Promise<Buffer>((ok, no) =>
  scrypt(pw.normalize("NFKC"), salt, 32, { N: n, r: 8, p: 1, maxmem: 128 * n * 8 * 2 }, (e, k) => (e ? no(e) : ok(k))));

// Aynı anda çok sayıda parola özeti sunucuyu yormasın.
let running = 0;
const waiting: (() => void)[] = [];
async function slot<T>(f: () => Promise<T>): Promise<T> {
  if (running >= 2) {
    if (waiting.length >= 40) throw new Error("yogun");
    await new Promise<void>((r) => waiting.push(r));
  }
  running++;
  try { return await f(); } finally { running--; waiting.shift()?.(); }
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${N}$${salt.toString("base64")}$${(await slot(() => derive(pw, salt, N))).toString("base64")}`;
}
const DUMMY = `scrypt$${N}$${Buffer.alloc(16).toString("base64")}$${Buffer.alloc(32).toString("base64")}`;
/** Kullanıcı yoksa da aynı süre harcanır. */
export async function checkPassword(pw: string, hash: string | null): Promise<boolean> {
  const [, n, salt, key] = (hash ?? DUMMY).split("$");
  const got = await slot(() => derive(pw, Buffer.from(salt, "base64"), Number(n)));
  return timingSafeEqual(got, Buffer.from(key, "base64")) && hash !== null;
}

/* ---------- Doğrulama ---------- */
export function cleanEmail(v: unknown): string | null {
  const e = typeof v === "string" ? v.trim().toLowerCase() : "";
  return e.length <= 254 && /^[^\s@<>"(),;:\\[\]]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(e) ? e : null;
}
export function passwordProblem(v: unknown): string | null {
  if (typeof v !== "string" || v.length < 10) return "Parola en az 10 karakter olmalı.";
  if (v.length > 200) return "Parola en fazla 200 karakter olabilir.";
  return new Set(v).size < 5 ? "Parola çok basit, biraz daha karışık bir parola seç." : null;
}

/* ---------- Hız sınırı (tek süreç, bellekte) ---------- */
const hits = ((globalThis as { __hits?: Map<string, { n: number; until: number }> }).__hits ??= new Map());
export function allow(key: string, max: number, minutes: number): boolean {
  const now = Date.now();
  if (hits.size > 20_000) for (const [k, v] of hits) if (v.until < now) hits.delete(k);
  const h = hits.get(key);
  if (!h || h.until < now) { hits.set(key, { n: 1, until: now + minutes * 60_000 }); return true; }
  return ++h.n <= max;
}
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("cf-connecting-ip") ?? h.get("x-real-ip") ?? "yerel";
}

/* ---------- Oturum ---------- */
export async function startSession(userId: string) {
  const token = newToken();
  const db = await getDb();
  await db.delete(s.sessions).where(sql`${s.sessions.expiresAt} < now()`);
  await db.insert(s.sessions).values({ tokenHash: sha(token), userId, expiresAt: new Date(Date.now() + DAYS * 86_400_000) });
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: DAYS * 86_400 });
}
export async function endSession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await (await getDb()).delete(s.sessions).where(eq(s.sessions.tokenHash, sha(t)));
  jar.delete({ name: COOKIE, path: "/", secure: process.env.NODE_ENV === "production" });
}
/** Parola değişince diğer cihazlardaki oturumlar kapanır. */
export async function endAllSessions(userId: string) {
  await (await getDb()).delete(s.sessions).where(eq(s.sessions.userId, userId));
}

export const currentUser = cache(async (): Promise<User | null> => {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t || t.length > 100) return null;
  const [u] = await rows<User>(sql`
    SELECT u.id, u.email, u.role, u.email_verified_at IS NOT NULL AS verified,
           u.handle, u.shelf_public AS "shelfPublic", u.wishlist_digest AS "wishlistDigest"
    FROM sessions x JOIN users u ON u.id = x.user_id WHERE x.token_hash = ${sha(t)} AND x.expires_at > now()`);
  return u ?? null;
});
export async function requireUser(back: string): Promise<User> {
  return (await currentUser()) ?? redirect(`/giris?don=${encodeURIComponent(back)}`);
}
export async function requireAdmin(): Promise<User> {
  const u = await currentUser();
  if (u?.role !== "admin") notFound();
  return u;
}
/** Yalnızca site içi adreslere dönülür. */
export const safeBack = (v: unknown) => (typeof v === "string" && /^\/(?![/\\])[^\s\\]{0,300}$/.test(v) ? v : "/kitapligim");

/* ---------- Tek kullanımlık bağlantılar ---------- */
export async function makeToken(userId: string, kind: "verify" | "reset", minutes: number) {
  const token = newToken();
  const db = await getDb();
  await db.delete(s.authTokens).where(sql`${s.authTokens.expiresAt} < now() OR (${s.authTokens.userId} = ${userId} AND ${s.authTokens.kind} = ${kind})`);
  await db.insert(s.authTokens).values({ tokenHash: sha(token), userId, kind, expiresAt: new Date(Date.now() + minutes * 60_000) });
  return token;
}
export async function useToken(token: string, kind: "verify" | "reset"): Promise<string | null> {
  const [t] = await (await getDb()).delete(s.authTokens)
    .where(and(eq(s.authTokens.tokenHash, sha(token)), eq(s.authTokens.kind, kind), gt(s.authTokens.expiresAt, new Date())))
    .returning({ userId: s.authTokens.userId });
  return t?.userId ?? null;
}
export async function markVerified(userId: string) {
  await (await getDb()).update(s.users).set({ emailVerifiedAt: new Date() }).where(and(eq(s.users.id, userId), isNull(s.users.emailVerifiedAt)));
}
