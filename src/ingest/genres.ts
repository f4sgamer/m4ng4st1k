import { readFileSync } from "node:fs";
import path from "node:path";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as s from "@/db/schema";
import { slugify } from "@/lib/text";
import { seriesKey } from "./parse";

/** genres.txt'deki elle hazırlanmış tür/tamamlanma bilgisini, türü olmayan serilere işler. */
export async function applyGenres() {
  const db = await getDb();
  const lines = readFileSync(path.join(process.cwd(), "src/ingest/genres.txt"), "utf8").split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#")).map((l) => l.split("|"))
    .map(([name, gs, done]) => ({ key: seriesKey(name), genres: gs.split(","), done: done === "tamam" }))
    .sort((a, b) => b.key.length - a.key.length);
  const all = [...new Set(lines.flatMap((l) => l.genres))];
  await db.insert(s.genres).values(all.map((name) => ({ name, slug: slugify(name) }))).onConflictDoNothing();
  const ids = new Map((await db.select().from(s.genres).where(inArray(s.genres.name, all))).map((g) => [g.name, g.id]));
  for (const se of await db.select().from(s.series).where(sql`NOT EXISTS (SELECT 1 FROM series_genres x WHERE x.series_id = ${s.series.id})`)) {
    const keys = [se.title, ...se.aliases].map(seriesKey);
    const hit = lines.find((l) => keys.some((k) => k.startsWith(l.key)));
    if (!hit) continue;
    await db.insert(s.seriesGenres).values(hit.genres.map((g) => ({ seriesId: se.id, genreId: ids.get(g)! }))).onConflictDoNothing();
    if (hit.done) await db.update(s.series).set({ jpStatus: "completed" }).where(and(eq(s.series.id, se.id), sql`${s.series.jpStatus} IS NULL`));
  }
}

