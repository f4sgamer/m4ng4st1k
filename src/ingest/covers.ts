import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import * as cheerio from "cheerio";
import sharp from "sharp";
import { eq, sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import { volumes } from "@/db/schema";
import { COVER_DIR } from "@/lib/covers";
import { toneOf } from "./shelves";
import { BlockedError, PoliteClient } from "./http";
import { KSY_COVER_HOST } from "./stores";

const HOSTS = new Set(["img.kitapyurdu.com", "i.dr.com.tr", "cdn.ravzakitap.com", "www.gerekliseyler.com.tr", "www.istanbulkitapcisi.com", "cdn.bkmkitap.com", "cdn.kitapsec.com", "d31bmgqpw6lr6h.cloudfront.net"]);
const MAX_BYTES = 8 * 1024 * 1024;

/** Kapakları robots.txt'ye uyarak, sunucu başına 2 saniyede bir indirir; 480 px webp olarak saklar. */
export async function downloadCovers(limit: number) {
  const todo = await rows<{ id: number; url: string }>(sql`
    SELECT v.id, v.cover_url AS url FROM volumes v
    WHERE v.cover_url IS NOT NULL AND v.cover_file IS NULL
      -- İndirilemeyecek sunuculardaki kapaklar kotayı doldurmasın.
      AND (substring(v.cover_url from '^https://([^/]+)/') IN (${sql.join([...HOSTS].map((h) => sql`${h}`), sql`, `)})
           OR substring(v.cover_url from '^https://([^/]+)/') ~ ${KSY_COVER_HOST.source})
    ORDER BY v.id DESC LIMIT ${limit}`);
  if (!todo.length) return console.log("Kapaklar güncel.");
  await mkdir(COVER_DIR, { recursive: true });
  const db = await getDb();
  const byHost = new Map<string, typeof todo>();
  for (const t of todo) {
    const host = URL.parse(t.url)?.hostname ?? "";
    if (HOSTS.has(host) || KSY_COVER_HOST.test(host)) byHost.set(host, [...(byHost.get(host) ?? []), t]);
  }
  let done = 0, failed = 0;
  await Promise.all([...byHost].map(async ([host, list]) => {
    const http = new PoliteClient(`https://${host}`, 2000);
    let streak = 0;
    for (const t of list) {
      try {
        const buf = await http.getBuffer(t.url, MAX_BYTES);
        const out = await sharp(buf, { limitInputPixels: 40_000_000 }).rotate().resize({ width: 480, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
        const name = `${t.id}-${createHash("sha1").update(out).digest("hex").slice(0, 8)}.webp`;
        await writeFile(path.join(COVER_DIR, name), out);
        await db.update(volumes).set({ coverFile: name, tone: await toneOf(out) }).where(eq(volumes.id, t.id));
        done++; streak = 0;
      } catch (e) {
        failed++;
        if (failed <= 5) console.error("Kapak alınamadı:", t.url, e instanceof Error ? e.message : e);
        if ((e instanceof BlockedError && /reddetti|robots/.test(e.message)) || ++streak >= 10) return;
      }
    }
  }));
  console.log(`Kapak: ${done} indirildi, ${failed} hata.`);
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
/** Kitapseç ISBN aramasındaki, ISBN'i birebir aynı ürünün kapağı. */
export function kitapsecCoverForIsbn(html: string, isbn: string): string | null {
  const $ = cheerio.load(html);
  const row = $(".Ks_UrunSatir").filter((_, el) => $(el).find('meta[itemprop="sku"]').attr("content")?.replace(/\D/g, "") === isbn).first();
  const src = row.find('meta[itemprop="image"]').attr("content");
  const u = URL.parse(src ?? "");
  return u && u.protocol === "https:" && u.hostname === "cdn.kitapsec.com" ? u.href : null;
}

/**
 * Hiçbir mağazada kapağı olmayan ama ISBN'i bilinen ciltlerin kapağını D&R'ın, bulunamazsa Kitapseç'in ISBN aramasından bulur
 * (ör. yalnızca yayınevi dükkânında satılan ciltler). Bulunamayan cilt bir hafta sonra yeniden denenir.
 */
export async function findCoversByIsbn(limit: number) {
  const todo = await rows<{ id: number; isbn: string }>(sql`
    SELECT v.id, v.isbn FROM volumes v
    WHERE v.cover_url IS NULL AND v.cover_file IS NULL AND v.isbn IS NOT NULL
      AND (v.cover_checked_at IS NULL OR v.cover_checked_at < now() - interval '7 days')
    ORDER BY v.id DESC LIMIT ${limit}`);
  if (!todo.length) return;
  const db = await getDb();
  const dr = new PoliteClient(DR, 2000, DR_ISBN_SEARCH);
  const ks = new PoliteClient(KS, 2000);
  let found = 0, errors = 0, drOk = true;
  for (const t of todo) {
    try {
      let url: string | null = null;
      if (drOk) {
        try { url = drCoverForIsbn(await dr.get(`${DR}/search?q=${t.isbn}`), t.isbn); }
        catch (e) {
          // Bulunamayan ISBN 404 verebilir; engellenirsek D&R'ı bu tur için bırak.
          if (e instanceof BlockedError && /reddetti|robots|Başka siteye/.test(e.message)) drOk = false;
        }
      }
      url ??= kitapsecCoverForIsbn(await ks.get(`${KS}/Arama/index.php?a=${t.isbn}`), t.isbn);
      await db.update(volumes).set({ coverCheckedAt: new Date(), ...(url ? { coverUrl: url } : {}) }).where(eq(volumes.id, t.id));
      if (url) found++;
    } catch (e) {
      if (++errors <= 3) console.error("ISBN kapak araması:", t.isbn, e instanceof Error ? e.message : e);
      if (e instanceof BlockedError || errors > 5) break;
    }
  }
  console.log(`ISBN ile kapak: ${todo.length} cilt arandı, ${found} kapak bulundu, ${errors} hata.`);
}
