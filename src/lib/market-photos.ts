import { readdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { COVER_DIR } from "./covers";

export const PHOTO_DIR = path.join(/*turbopackIgnore: true*/ COVER_DIR, "ilan");
const NAME = /^ilan-[0-9a-f]{16,32}\.webp$/;
const KEEP_MS = 7 * 86_400_000;

/** Yüklenip hiçbir ilana veya anlaşmazlık kaydına bağlanmamış, bir haftadan eski fotoğrafları siler. */
export async function cleanMarketPhotos(dir = PHOTO_DIR): Promise<number> {
  const files = (await readdir(dir).catch(() => [])).filter((f) => NAME.test(f));
  if (!files.length) return 0;
  const used = new Set((await rows<{ p: string }>(sql`
    SELECT unnest(photos) AS p FROM market_listings UNION SELECT unnest(dispute_photos) FROM market_orders`)).map((x) => path.posix.basename(x.p)));
  let n = 0;
  for (const f of files) {
    if (used.has(f)) continue;
    const file = path.join(/*turbopackIgnore: true*/ dir, f);
    const s = await stat(file).catch(() => null);
    if (s && Date.now() - s.mtimeMs > KEEP_MS) { await unlink(file).catch(() => {}); n++; }
  }
  return n;
}
