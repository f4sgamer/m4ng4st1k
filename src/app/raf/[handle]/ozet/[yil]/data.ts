import { cache } from "react";
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { cleanYear, yearSummary } from "@/lib/year-summary";

/** Herkese açık raf sahibinin yıllık özeti; raf gizliyse null. */
export const publicYear = cache(async (handle: string, yil: string) => {
  const clean = handle.trim().toLowerCase();
  if (!/^[a-z0-9_-]{3,24}$/.test(clean) || !/^\d{4}$/.test(yil)) return null;
  const year = cleanYear(yil);
  if (String(year) !== yil) return null;
  const [u] = await rows<{ id: string; handle: string }>(sql`SELECT id, handle FROM users WHERE handle = ${clean} AND shelf_public = true`);
  if (!u) return null;
  return { userId: u.id, handle: u.handle, summary: await yearSummary(u.id, year) };
});
