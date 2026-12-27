import { randomBytes } from "node:crypto";
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { GIF_ID, IMG_NAME, isGifId } from "./chat-shared";
import { COVER_DIR } from "./covers";

const IMG_DIR = path.join(/*turbopackIgnore: true*/ COVER_DIR, "sohbet");
const GIF_DIR = path.join(/*turbopackIgnore: true*/ COVER_DIR, "sohbet-gif");
const inside = (dir: string, name: string) => path.join(/*turbopackIgnore: true*/ dir, name);

const MAX_FRAMES = 120;

// Hareketli görsel işlemek işlemciyi yorar: aynı anda en çok iki iş yürür, gerisi sırada bekler.
let running = 0;
const waiting: (() => void)[] = [];
async function slot<T>(f: () => Promise<T>): Promise<T> {
  if (running >= 2) {
    if (waiting.length >= 60) throw new Error("yogun");
    await new Promise<void>((r) => waiting.push(r));
  }
  running++;
  try { return await f(); } finally { running--; waiting.shift()?.(); }
}

async function toWebp(raw: Buffer, max: number, stillMax: number): Promise<{ data: Buffer; w: number; h: number }> {
  const meta = await sharp(raw, { limitInputPixels: 50_000_000 }).metadata();
  const frames = meta.pages ?? 1;
  const animated = frames > 1;
  const pages = animated ? Math.min(frames, MAX_FRAMES) : 1;
  const img = sharp(raw, { pages, limitInputPixels: 260_000_000 });
  const side = animated ? max : stillMax;
  // Yeniden kodlama, fotoğraftaki konum ve cihaz bilgisini (EXIF) de atar.
  const base = animated ? img : img.rotate();
  const { data, info } = await base
    .resize({ width: side, height: side, fit: "inside", withoutEnlargement: true })
    .webp(animated ? { quality: 58, effort: 2 } : { quality: 80 })
    .toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.pageHeight ?? info.height };
}

/* ---------- Kullanıcının yüklediği görseller ---------- */

export async function saveUpload(userId: string, raw: Buffer): Promise<{ name: string; w: number; h: number }> {
  const { data, w, h } = await slot(() => toWebp(raw, 420, 1600));
  const name = `s-${randomBytes(12).toString("hex")}.webp`;
  await mkdir(IMG_DIR, { recursive: true });
  await writeFile(inside(IMG_DIR, name), data);
  await rows(sql`INSERT INTO chat_uploads (name, user_id, width, height) VALUES (${name}, ${userId}, ${w}, ${h}) RETURNING name`);
  return { name, w, h };
}

/** Kaldırılan ya da silinen mesajın (veya gizlenen başlığın) görseli sunulmaz; yönetici inceleme için görebilir. */
export async function readUpload(name: string, viewer: { id: string; role: string } | null): Promise<Buffer | null> {
  if (!IMG_NAME.test(name)) return null;
  const [u] = await rows<{ userId: string; postId: number | null; hidden: boolean | null }>(sql`
    SELECT c.user_id AS "userId", c.post_id AS "postId", (p.hidden OR t.hidden) AS hidden
    FROM chat_uploads c LEFT JOIN posts p ON p.id = c.post_id LEFT JOIN threads t ON t.id = p.thread_id WHERE c.name = ${name}`);
  if (!u) return null;
  if ((u.postId === null || u.hidden) && viewer?.role !== "admin" && viewer?.id !== u.userId) return null;
  if (u.hidden && viewer?.role !== "admin") return null;
  return readFile(inside(IMG_DIR, name)).catch(() => null);
}

export async function dropUploads(names: string[]) {
  for (const n of names) if (IMG_NAME.test(n)) await unlink(inside(IMG_DIR, n)).catch(() => {});
}

/* ---------- Anime GIF'leri ---------- */

const SOURCE = "https://nekos.best/api/v2";
const UA = { "User-Agent": "chat-gif-picker/1.0" };
const busy = new Map<string, Promise<Buffer | null>>();

/**
 * GIF'i kaynaktan bir kez indirir, küçük bir hareketli WebP'ye çevirip saklar (birkaç MB yerine ~50–300 KB).
 * Kullanıcının tarayıcısı üçüncü tarafa hiç bağlanmaz. Adres yalnızca bilinen tür + kimlikten kurulur.
 */
export async function gifFile(id: string, fetchIfMissing: boolean): Promise<Buffer | null> {
  const m = GIF_ID.exec(id);
  if (!m || !isGifId(id)) return null;
  const name = `${m[1]}-${m[2]}.webp`;
  const file = inside(GIF_DIR, name);
  const have = await readFile(file).catch(() => null);
  if (have || !fetchIfMissing) return have;
  let job = busy.get(id);
  if (!job) {
    job = slot(async () => {
      const res = await fetch(`${SOURCE}/${m[1]}/${m[2]}.gif`, { headers: UA, signal: AbortSignal.timeout(12_000), redirect: "error" });
      const len = Number(res.headers.get("content-length") ?? 0);
      if (!res.ok || len > 12 * 1024 * 1024) return null;
      const raw = Buffer.from(await res.arrayBuffer());
      if (raw.length > 12 * 1024 * 1024) return null;
      const { data } = await toWebp(raw, 300, 300);
      await mkdir(GIF_DIR, { recursive: true });
      const tmp = `${file}.${randomBytes(4).toString("hex")}`;
      await writeFile(tmp, data);
      await rename(tmp, file);
      return data;
    }).catch(() => null).finally(() => busy.delete(id));
    busy.set(id, job);
  }
  return job;
}

export async function gifSize(id: string): Promise<{ w: number; h: number } | null> {
  const buf = await gifFile(id, true);
  if (!buf) return null;
  const m = await sharp(buf).metadata();
  return m.width && (m.pageHeight ?? m.height) ? { w: m.width, h: m.pageHeight ?? m.height! } : null;
}

export type GifHit = { id: string; from: string | null; w: number; h: number };
const listCache = new Map<string, { at: number; hits: GifHit[] }>();

/** Türe göre ya da anime adına göre GIF listesi. Aynı istek 30 dakika bellekte tutulur. */
export async function gifList(q: { cat: string; page: number } | { anime: string }): Promise<GifHit[]> {
  const key = "cat" in q ? `${q.cat}:${q.page}` : `ara:${q.anime.toLowerCase()}`;
  const hit = listCache.get(key);
  if (hit && Date.now() - hit.at < 30 * 60_000) return hit.hits;
  const url = "cat" in q ? `${SOURCE}/${q.cat}?amount=12` : `${SOURCE}/search?query=${encodeURIComponent(q.anime)}&type=2&amount=20`;
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!res?.ok) return hit?.hits ?? [];
  const data = (await res.json().catch(() => null)) as { results?: { url?: string; anime_name?: string; dimensions?: { width: number; height: number } }[] } | null;
  const seen = new Set<string>();
  const hits = (data?.results ?? []).flatMap((r): GifHit[] => {
    const id = r.url?.startsWith(`${SOURCE}/`) ? r.url.slice(SOURCE.length + 1).replace(/\.gif$/, "") : "";
    if (!isGifId(id) || seen.has(id)) return [];
    seen.add(id);
    return [{ id, from: r.anime_name?.slice(0, 80) ?? null, w: r.dimensions?.width || 480, h: r.dimensions?.height || 270 }];
  });
  if (listCache.size > 300) listCache.clear();
  if (hits.length) listCache.set(key, { at: Date.now(), hits });
  return hits;
}

/* ---------- Temizlik ---------- */

/** Gönderilmeyen yüklemeler bir gün, hiçbir mesajda kullanılmayan GIF kopyaları 14 gün sonra silinir. */
export async function cleanChatMedia(): Promise<number> {
  let n = 0;
  const old = await rows<{ name: string }>(sql`DELETE FROM chat_uploads WHERE post_id IS NULL AND created_at < now() - interval '1 day' RETURNING name`);
  await dropUploads(old.map((o) => o.name));
  n += old.length;
  const known = new Set((await rows<{ name: string }>(sql`SELECT name FROM chat_uploads`)).map((x) => x.name));
  for (const f of await readdir(IMG_DIR).catch(() => [])) {
    const s = await stat(inside(IMG_DIR, f)).catch(() => null);
    // Hesabı silinen kullanıcının kaydı veritabanından gitmiştir; dosyası da kalmaz.
    if (s && IMG_NAME.test(f) && !known.has(f) && Date.now() - s.mtimeMs > 3_600_000) { await dropUploads([f]); n++; }
  }
  const files = await readdir(GIF_DIR).catch(() => []);
  if (files.length) {
    const used = new Set((await rows<{ id: string }>(sql`
      SELECT DISTINCT m->>'id' AS id FROM posts, jsonb_array_elements(media) m WHERE media IS NOT NULL AND jsonb_typeof(media) = 'array' AND m->>'t' = 'gif'`))
      .map((x) => `${x.id.replace("/", "-")}.webp`));
    for (const f of files) {
      const s = await stat(inside(GIF_DIR, f)).catch(() => null);
      if (s && !used.has(f) && Date.now() - s.mtimeMs > 14 * 86_400_000) { await unlink(inside(GIF_DIR, f)).catch(() => {}); n++; }
    }
  }
  return n;
}
