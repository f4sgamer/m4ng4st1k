import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { eq, sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import * as s from "@/db/schema";
import { COVER_DIR } from "@/lib/covers";
import { composeSeriesDescription, resolveAnimeGuide } from "./anime-guides";
import { seriesKey } from "./parse";

const read = (f: string) => readFileSync(path.join(process.cwd(), "src/ingest", f), "utf8").split(/\r?\n/)
  .filter((l) => l && !l.startsWith("#")).map((l) => l.split("|"))
  .map(([name, a, b]) => ({ key: seriesKey(name), a: a ?? "", b: b ?? "" })).sort((x, y) => y.key.length - x.key.length);

/** Her seriye tek bir raf (kategori) ve varsa kısa özet verir; anime kapsam cümlesini korur. */
export async function applyShelves() {
  const db = await getDb();
  const raf = read("raf.txt"), genres = read("genres.txt");
  for (const se of await db.select().from(s.series)) {
    if (se.editedByAdmin) continue;
    const keys = [se.title, ...se.aliases].map(seriesKey);
    const find = (list: typeof raf) => list.find((l) => keys.some((k) => k.startsWith(l.key)));
    const r = find(raf);
    const shelf = r?.a || find(genres)?.a.split(",")[0] || "Diğer";
    const baseDesc = r?.b || se.description;
    const guide = resolveAnimeGuide(se);
    const description = guide ? composeSeriesDescription(baseDesc, guide) : baseDesc;
    if (shelf !== se.shelf || description !== se.description) await db.update(s.series).set({ shelf, description }).where(eq(s.series.id, se.id));
  }
}

const hex = (n: number) => Math.round(n).toString(16).padStart(2, "0");
/** Kapağın baskın rengi, sırtta beyaz yazı okunacak kadar koyulaştırılır. */
export async function toneOf(img: Buffer | string): Promise<string> {
  const { dominant: d } = await sharp(img).resize(64, 96, { fit: "fill" }).toColourspace("srgb").stats();
  const lum = (0.2126 * d.r + 0.7152 * d.g + 0.0722 * d.b) / 255;
  const k = lum > 0.32 ? 0.32 / lum : 1;
  const lift = lum < 0.06 ? 26 : 0;
  return `#${[d.r, d.g, d.b].map((c) => hex(Math.min(255, c * k + lift))).join("")}`;
}

export async function fillTones() {
  const db = await getDb();
  for (const v of await rows<{ id: number; f: string }>(sql`SELECT id, cover_file AS f FROM volumes WHERE cover_file IS NOT NULL AND tone IS NULL`))
    try {
      await db.update(s.volumes).set({ tone: await toneOf(path.join(COVER_DIR, v.f)) }).where(eq(s.volumes.id, v.id));
    } catch { /* dosya yoksa atla */ }
}
