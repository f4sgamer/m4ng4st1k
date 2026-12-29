import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import * as cheerio from "cheerio";
import sharp from "sharp";
import { eq, sql, type SQL } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import { volumes } from "@/db/schema";
import { COVER_DIR, MIN_COVER_WIDTH } from "@/lib/covers";
import { toneOf } from "./shelves";
import { BlockedError, PoliteClient } from "./http";
import { KSY_COVER_HOST } from "./stores";

/**
 * Kapak indirilen sunucular. Kitap Ambarı'nın CDN'i (cloudfront) robots.txt'sini vermediği için listede yok:
 * oradan kapak alınamıyor, o ciltler ISBN aramasına bırakılır.
 */
const HOSTS = ["img.kitapyurdu.com", "i.dr.com.tr", "cdn.ravzakitap.com", "www.gerekliseyler.com.tr", "www.istanbulkitapcisi.com", "cdn.bkmkitap.com", "cdn.kitapsec.com"];
const MAX_BYTES = 25 * 1024 * 1024;
const HOST_RE = "^https://([^/]+)/";
const downloadable = (col: SQL) => sql`(substring(${col} from ${HOST_RE}) IN (${sql.join(HOSTS.map((h) => sql`${h}`), sql`, `)})
  OR substring(${col} from ${HOST_RE}) ~ ${KSY_COVER_HOST.source})`;

/** Mağaza listesindeki küçük önizlemenin aynı sunucudaki büyük sürümü; bilinmiyorsa adres aynen döner. */
export function largeCoverUrl(url: string): string {
  const u = URL.parse(url);
  // Gerekli Şeyler: "naruto-51-kapak_min.jpg" (190 px) → "naruto-51-kapak.jpg" (900 px)
  if (u?.hostname === "www.gerekliseyler.com.tr") return url.replace(/_min(\.\w+)(?=$|\?)/, "$1");
  // T-Soft: "...-63-K.jpg" (küçük, 180 px) → "...-63-B.jpg" (büyük, 320-500 px)
  if (u?.hostname === "cdn.ravzakitap.com" || u?.hostname === "www.istanbulkitapcisi.com") return url.replace(/-[KO](\.\w+)(?=$|\?)/, "-B$1");
  return url;
}

/** Kapağı webp'ye çevirir; MIN_COVER_WIDTH'ten darsa null döner. */
export async function encodeCover(buf: Buffer): Promise<Buffer | null> {
  const { data, info } = await sharp(buf, { limitInputPixels: 100_000_000 }).rotate()
    .resize({ width: 480, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
  return info.width >= MIN_COVER_WIDTH ? data : null;
}

/** Kapağı olmayan ciltlere, bağlı ilanlardan indirilebilir ve daha önce elenmemiş bir kapak adresi seçer. */
export async function pickCoverUrls() {
  await (await getDb()).execute(sql`
    UPDATE volumes v SET cover_url = (
      SELECT l.cover_url FROM listings l
      WHERE l.volume_id = v.id AND l.cover_url IS NOT NULL AND l.cover_url <> ALL(v.cover_rejected) AND ${downloadable(sql`l.cover_url`)}
      ORDER BY l.id LIMIT 1)
    WHERE v.cover_file IS NULL AND (v.cover_url IS NULL OR v.cover_url = ANY(v.cover_rejected) OR NOT ${downloadable(sql`v.cover_url`)})`);
}

/**
 * Eskiden boyuta bakılmadan indirilmiş küçük kapakları bırakır; ciltler yeniden kapak aranacaklar arasına döner.
 * Yenisi bulunana kadar serinin komşu cildinin kapağı ya da yazılı kapak görünür.
 */
export async function dropSmallCovers(): Promise<number> {
  const db = await getDb();
  let dropped = 0;
  for (const v of await rows<{ id: number; f: string; url: string | null }>(sql`SELECT id, cover_file AS f, cover_url AS url FROM volumes WHERE cover_file IS NOT NULL`)) {
    let width: number;
    try { ({ width } = await sharp(path.join(COVER_DIR, v.f)).metadata()); } catch { continue; /* dosya yoksa dokunma */ }
    if (width >= MIN_COVER_WIDTH) continue;
    const retry = v.url !== null && largeCoverUrl(v.url) !== v.url;
    await db.execute(retry || !v.url
      ? sql`UPDATE volumes SET cover_file = NULL, cover_checked_at = NULL WHERE id = ${v.id}`
      : sql`UPDATE volumes SET cover_file = NULL, cover_checked_at = NULL, cover_url = NULL, cover_rejected = array_append(cover_rejected, ${v.url}::text) WHERE id = ${v.id}`);
    dropped++;
  }
  if (dropped) await pickCoverUrls();
  return dropped;
}

/** Adres kalıcı olarak kullanılamaz (yok, görsel değil, çok büyük): yeniden denemek yerine sıradaki kaynağa geçilir. */
const isDeadUrl = (e: unknown) => e instanceof BlockedError && /^(HTTP 4(04|10)|Görsel değil|Dosya çok büyük)/.test(e.message);

/**
 * Kapakları robots.txt'ye uyarak, sunucu başına 2 saniyede bir indirir; 480 px webp olarak saklar.
 * Dar çıkan kapak elenir ve cildin başka mağazadaki kapağı denenir. minutes: tur başına değil, toplam süre sınırı.
 */
export async function downloadCovers(limit: number, minutes = 25) {
  const deadline = Date.now() + minutes * 60_000;
  await mkdir(COVER_DIR, { recursive: true });
  const db = await getDb();
  const clients = new Map<string, PoliteClient>();
  const stopped = new Set<string>();
  const tried = new Set<string>();
  let done = 0, small = 0, failed = 0;
  for (let budget = limit; budget > 0 && Date.now() < deadline;) {
    await pickCoverUrls();
    const todo = (await rows<{ id: number; url: string }>(sql`
      SELECT v.id, v.cover_url AS url FROM volumes v
      WHERE v.cover_url IS NOT NULL AND v.cover_file IS NULL AND ${downloadable(sql`v.cover_url`)}
      ORDER BY v.id DESC`)).filter((t) => !tried.has(`${t.id} ${t.url}`) && !stopped.has(new URL(t.url).hostname)).slice(0, budget);
    if (!todo.length) break;
    budget -= todo.length;
    const byHost = new Map<string, typeof todo>();
    for (const t of todo) {
      const host = new URL(t.url).hostname;
      byHost.set(host, [...(byHost.get(host) ?? []), t]);
    }
    await Promise.all([...byHost].map(async ([host, list]) => {
      const http = clients.get(host) ?? new PoliteClient(`https://${host}`, 2000);
      clients.set(host, http);
      let streak = 0;
      const reject = (t: { id: number; url: string }) =>
        db.execute(sql`UPDATE volumes SET cover_url = NULL, cover_rejected = array_append(cover_rejected, ${t.url}::text) WHERE id = ${t.id}`);
      for (const t of list) {
        if (Date.now() > deadline) return;
        tried.add(`${t.id} ${t.url}`);
        try {
          const out = await encodeCover(await http.getBuffer(largeCoverUrl(t.url), MAX_BYTES));
          streak = 0;
          if (!out) { small++; await reject(t); continue; }
          const name = `${t.id}-${createHash("sha1").update(out).digest("hex").slice(0, 8)}.webp`;
          await writeFile(path.join(COVER_DIR, name), out);
          await db.update(volumes).set({ coverFile: name, tone: await toneOf(out) }).where(eq(volumes.id, t.id));
          done++;
        } catch (e) {
          failed++;
          if (failed <= 5) console.error("Kapak alınamadı:", t.url, e instanceof Error ? e.message : e);
          if (isDeadUrl(e)) { await reject(t); continue; }
          if ((e instanceof BlockedError && /reddetti|robots/.test(e.message)) || ++streak >= 10) { stopped.add(host); return; }
        }
      }
    }));
  }
  console.log(`Kapak: ${done} indirildi, ${small} düşük çözünürlük nedeniyle elendi, ${failed} hata.`);
}

const DR = "https://www.dr.com.tr";
/**
 * D&R'ın ISBN araması robots.txt'de yasak (/search?); D&R'dan alınan yazılı izinle yalnızca
 * "/search?q=<ISBN>" biçimindeki istekler bu kuraldan muaf tutulur.
 */
const DR_ISBN_SEARCH = /^\/search\?q=97[89]\d{10}$/;
/** D&R ISBN araması ürün sayfasına yönlendirir; sayfadaki gtin13 birebir aynıysa kapak alınır. */
export function drCoverForIsbn(html: string, isbn: string): string | null {
  if (html.match(/"gtin13"\s*:\s*"(\d{13})"/)?.[1] !== isbn) return null;
  const src = cheerio.load(html)('meta[property="og:image"]').attr("content")?.replace(/\/cache\/[^/]+\//, "/cache/600x600-0/");
  const u = URL.parse(src ?? "");
  return u && u.protocol === "https:" && u.hostname === "i.dr.com.tr" ? u.href : null;
}

const KS = "https://www.kitapsec.com";
/** Kitapseç ISBN aramasındaki, ISBN'i birebir aynı ürünün sayfası (aramadaki görsel yalnızca 110 px'tir). */
export function kitapsecProductForIsbn(html: string, isbn: string): string | null {
  const $ = cheerio.load(html);
  const row = $(".Ks_UrunSatir").filter((_, el) => $(el).find('meta[itemprop="sku"]').attr("content")?.replace(/\D/g, "") === isbn).first();
  const u = URL.parse(row.find('meta[itemprop="url"]').attr("content") ?? "", KS);
  return u && u.origin === KS && u.pathname.startsWith("/Products/") ? u.href : null;
}
/** Kitapseç ürün sayfasındaki büyük kapak (500 px). */
export function kitapsecPageCover(html: string): string | null {
  const u = URL.parse(cheerio.load(html)("#dtyResimlerIc a.lightbox").first().attr("href") ?? "");
  return u && u.protocol === "https:" && u.hostname === "cdn.kitapsec.com" ? u.href : null;
}

/**
 * Hiçbir mağazada kapağı olmayan ama ISBN'i bilinen ciltlerin kapağını D&R'ın, bulunamazsa Kitapseç'in ISBN aramasından bulur
 * (ör. yalnızca yayınevi dükkânında satılan ciltler). Bulunamayan cilt bir hafta sonra yeniden denenir.
 */
export async function findCoversByIsbn(limit: number, minutes = 25) {
  const deadline = Date.now() + minutes * 60_000;
  const todo = await rows<{ id: number; isbn: string; rejected: string[] }>(sql`
    SELECT v.id, v.isbn, v.cover_rejected AS rejected FROM volumes v
    WHERE v.cover_url IS NULL AND v.cover_file IS NULL AND v.isbn IS NOT NULL
      AND (v.cover_checked_at IS NULL OR v.cover_checked_at < now() - interval '7 days')
    ORDER BY v.id DESC LIMIT ${limit}`);
  if (!todo.length) return;
  const db = await getDb();
  const dr = new PoliteClient(DR, 2000, DR_ISBN_SEARCH);
  const ks = new PoliteClient(KS, 2000);
  let searched = 0, found = 0, errors = 0, drOk = true;
  for (const t of todo) {
    if (Date.now() > deadline) break;
    searched++;
    const usable = (u: string | null) => (u && !t.rejected.includes(u) ? u : null);
    try {
      let url: string | null = null;
      if (drOk) {
        try { url = usable(drCoverForIsbn(await dr.get(`${DR}/search?q=${t.isbn}`), t.isbn)); }
        catch (e) {
          // Bulunamayan ISBN 404 verebilir; engellenirsek D&R'ı bu tur için bırak.
          if (e instanceof BlockedError && /reddetti|robots|Başka siteye/.test(e.message)) drOk = false;
        }
      }
      if (!url) {
        const product = kitapsecProductForIsbn(await ks.get(`${KS}/Arama/index.php?a=${t.isbn}`), t.isbn);
        if (product) url = usable(kitapsecPageCover(await ks.get(product)));
      }
      await db.update(volumes).set({ coverCheckedAt: new Date(), ...(url ? { coverUrl: url } : {}) }).where(eq(volumes.id, t.id));
      if (url) found++;
    } catch (e) {
      if (++errors <= 3) console.error("ISBN kapak araması:", t.isbn, e instanceof Error ? e.message : e);
      if (e instanceof BlockedError || errors > 5) break;
    }
  }
  console.log(`ISBN ile kapak: ${searched} cilt arandı, ${found} kapak bulundu, ${errors} hata.`);
}
