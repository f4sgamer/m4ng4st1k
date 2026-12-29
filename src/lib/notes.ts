import { and, eq, sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import * as s from "@/db/schema";
import { isValidHandle } from "./community-shared";
import {
  BUILTIN_STICKERS, NOTE_COLORS, NOTE_FONTS, PAPER_TONES, sanitizeBookNote,
  type BookNoteDoc, type NoteFont, type NoteItem, type PaperTone, type StickerId,
} from "./notes-shared";

export { BUILTIN_STICKERS, NOTE_COLORS, NOTE_FONTS, PAPER_TONES, sanitizeBookNote };
export type { BookNoteDoc, NoteFont, NoteItem, PaperTone, StickerId };

export async function getBookNote(userId: string, seriesId: number): Promise<BookNoteDoc> {
  const [row] = await rows<{ paperTone: string; rating: number | null; items: unknown; updatedAt: string }>(sql`
    SELECT paper_tone AS "paperTone", rating, items, updated_at::text AS "updatedAt"
    FROM book_notes WHERE user_id = ${userId} AND series_id = ${seriesId}`);
  if (!row) return { seriesId, paperTone: "cream", rating: null, items: [], updatedAt: null };
  const clean = sanitizeBookNote(row) ?? { paperTone: "cream" as PaperTone, rating: null, items: [] };
  return { seriesId, ...clean, updatedAt: row.updatedAt };
}

export async function saveBookNote(userId: string, seriesId: number, payload: unknown): Promise<BookNoteDoc | null> {
  const clean = sanitizeBookNote(payload);
  if (!clean) return null;
  if (!(await rows(sql`SELECT 1 FROM series WHERE id = ${seriesId}`)).length) return null;
  const now = new Date();
  await (await getDb()).insert(s.bookNotes).values({
    userId,
    seriesId,
    paperTone: clean.paperTone,
    rating: clean.rating,
    items: clean.items,
    updatedAt: now,
  }).onConflictDoUpdate({
    target: [s.bookNotes.userId, s.bookNotes.seriesId],
    set: { paperTone: clean.paperTone, rating: clean.rating, items: clean.items, updatedAt: now },
  });
  return { seriesId, ...clean, updatedAt: now.toISOString() };
}

export async function getPublicBookNote(handle: string, seriesId: number): Promise<BookNoteDoc | null> {
  const clean = handle.trim().toLowerCase();
  if (!isValidHandle(clean)) return null;
  const [u] = await rows<{ id: string }>(sql`SELECT id FROM users WHERE handle = ${clean} AND shelf_public = true`);
  if (!u) return null;
  // Raftan kaldırılan serinin notu sahibinde durur ama artık herkese açık değildir.
  const shown = await rows(sql`SELECT 1 FROM collection_items c JOIN volumes v ON v.id = c.volume_id WHERE c.user_id = ${u.id} AND v.series_id = ${seriesId} LIMIT 1`);
  return shown.length ? getBookNote(u.id, seriesId) : null;
}

export async function listUserNoteSeriesIds(userId: string): Promise<number[]> {
  const res = await rows<{ seriesId: number }>(sql`SELECT series_id AS "seriesId" FROM book_notes WHERE user_id = ${userId}`);
  return res.map((r) => r.seriesId);
}

export async function deleteBookNote(userId: string, seriesId: number) {
  await (await getDb()).delete(s.bookNotes).where(and(eq(s.bookNotes.userId, userId), eq(s.bookNotes.seriesId, seriesId)));
}
