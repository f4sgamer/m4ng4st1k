import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { eq, sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import { volumes } from "@/db/schema";
import { COVER_DIR } from "@/lib/covers";
import { toneOf } from "./shelves";
import { BlockedError, PoliteClient } from "./http";
import { KSY_COVER_HOST } from "./stores";

const HOSTS = new Set(["img.kitapyurdu.com", "i.dr.com.tr", "cdn.ravzakitap.com", "www.gerekliseyler.com.tr", "www.istanbulkitapcisi.com", "cdn.bkmkitap.com"]);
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
