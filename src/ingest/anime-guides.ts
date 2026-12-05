import { readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as s from "@/db/schema";
import { seriesKey } from "./parse";

export type AnimeGuideStatus = "aired" | "announced" | "none";

export type AnimeGuideEntry = {
  /** "aired": yayımlanmış anime var, "announced": duyurulmuş/yaklaşan, "none": anime uyarlaması yok */
  status: AnimeGuideStatus;
  /** Detaylı Türkçe anime devam notu (sezon/film/OVA, anime bölüm -> manga cilt/bölüm eşlemesi ve devam cildi) */
  animeNote: string;
  /** Anime sonrası mangaya devam edilecek cilt numarası; anime mangayı tamamen kapsıyorsa veya anime yoksa null */
  animeResumeVolume: number | null;
  /** Seri açıklamasına eklenen kısa anime kapsam özeti */
  descriptionAnimeSentence: string;
  /** raf.txt'de özeti bulunmayan seriler için kısa Türkçe hikâye özeti */
  baseDescription?: string;
  /** True ise mevcut (hatalı önek eşleşmeli) temel özeti baseDescription ile değiştirir */
  replaceBaseDescription?: boolean;
  /** Ek başlık/slug eşleştirmeleri */
  aliases?: string[];
};

export type AnimeGuideMap = Record<string, AnimeGuideEntry>;

export const NO_ANIME_NOTE = "Bu serinin animesi bulunamadı.";

let cachedGuides: AnimeGuideMap | null = null;
let cachedByKey: Map<string, AnimeGuideEntry> | null = null;

function loadGuides(): { bySlug: AnimeGuideMap; byKey: Map<string, AnimeGuideEntry> } {
  if (cachedGuides && cachedByKey) return { bySlug: cachedGuides, byKey: cachedByKey };
  const filePath = path.join(process.cwd(), "src/ingest/anime-guides.json");
  const raw = JSON.parse(readFileSync(filePath, "utf8")) as AnimeGuideMap;
  const byKey = new Map<string, AnimeGuideEntry>();
  for (const [slug, entry] of Object.entries(raw)) {
    const k = seriesKey(slug.replace(/-/g, " "));
    if (k && !byKey.has(k)) byKey.set(k, entry);
    for (const al of entry.aliases ?? []) {
      const ak = seriesKey(al);
      if (ak && !byKey.has(ak)) byKey.set(ak, entry);
    }
  }
  cachedGuides = raw;
  cachedByKey = byKey;
  return { bySlug: raw, byKey };
}

export function getAnimeGuideMap(): AnimeGuideMap {
  return loadGuides().bySlug;
}

/** Testlerde önbelleği sıfırlamak için. */
export function resetAnimeGuideCache(): void {
  cachedGuides = null;
  cachedByKey = null;
}

const EDITION_TAG_RE =
  /\s*\((?:[^)]*(?:varyant|kapak|ciltli|özel baskı|şömizli|kuşe|baskı|koleksiyon)[^)]*)\)\s*$/i;

export function resolveAnimeGuide(se: { slug: string; title: string; aliases?: string[] }): AnimeGuideEntry | null {
  const { bySlug, byKey } = loadGuides();
  if (bySlug[se.slug]) return bySlug[se.slug];

  const strippedTitle = se.title.replace(EDITION_TAG_RE, "").trim();
  const candidates = [
    se.slug.replace(/-/g, " "),
    se.title,
    ...(strippedTitle && strippedTitle !== se.title ? [strippedTitle] : []),
    ...(se.aliases ?? []),
  ];
  for (const c of candidates) {
    const k = seriesKey(c);
    if (k && byKey.has(k)) return byKey.get(k)!;
  }
  // "/" ile ayrılmış çift dilli başlıklarda parçaları da kontrol et (ör. "Ölüm Defteri / Death Note")
  for (const part of strippedTitle.split(/\s+\/\s+/)) {
    const k = seriesKey(part);
    if (k && byKey.has(k)) return byKey.get(k)!;
  }
  return null;
}

const ANIME_SENTENCE_MARKER =
  /\s*(?:Animesi\b|Animesinin\b|Anime filmi\b|Anime uyarlaması\b|Animasyon uyarlaması\b|Bu serinin (?:animesi|henüz yayımlanmış bir anime uyarlaması)\b|Donghua\b|Orijinal anime\b|OVA uyarlaması\b)[\s\S]*$/;

/** Önceki otomatik anime kapsam cümlesini temizleyip yalnızca temel seri özetini döndürür. */
export function stripAnimeDescriptionSuffix(description: string | null | undefined): string {
  const clean = (description ?? "").trim();
  if (!clean) return "";
  return clean.replace(ANIME_SENTENCE_MARKER, "").trim();
}

function ensurePunctuation(text: string): string {
  const t = text.trim();
  if (!t) return "";
  return /[.!?…]$/.test(t) ? t : `${t}.`;
}

/** Temel seri özeti ile anime bölüm/cilt kapsam cümlesini tekrar etmeden birleştirir. */
export function composeSeriesDescription(
  currentDescription: string | null | undefined,
  guide: AnimeGuideEntry | null,
): string | null {
  const baseRaw = (currentDescription ?? "").trim();
  if (!guide) return baseRaw || null;

  const sentence = ensurePunctuation(guide.descriptionAnimeSentence);
  if (!sentence) return baseRaw || guide.baseDescription?.trim() || null;

  const stripped = stripAnimeDescriptionSuffix(baseRaw);
  const overrideBase = guide.replaceBaseDescription ? guide.baseDescription?.trim() : "";
  const base = overrideBase || stripped || guide.baseDescription?.trim() || "";
  if (!base) return sentence;
  if (base.includes(sentence)) return base;
  return `${ensurePunctuation(base)} ${sentence}`;
}

/**
 * Tüm serilere doğrulanmış anime devam notunu, başlanacak cilt numarasını
 * ve anime kapsam bilgisini içeren seri açıklamasını idempotent biçimde işler.
 */
export async function applyAnimeGuides(): Promise<{ total: number; matched: number; updated: number }> {
  const db = await getDb();
  const all = await db.select().from(s.series);
  let matched = 0;
  let updated = 0;

  for (const se of all) {
    // Yönetici elle düzenlediyse ve zaten anime notu girdiyse dokunma.
    if (se.editedByAdmin && se.animeNote) continue;

    const guide = resolveAnimeGuide(se);
    if (!guide) continue;
    matched++;

    const nextAnimeNote = guide.animeNote.trim();
    const nextResumeVolume = guide.animeResumeVolume ?? null;
    const nextDescription = se.editedByAdmin
      ? se.description
      : composeSeriesDescription(se.description, guide);

    if (
      nextAnimeNote !== se.animeNote ||
      nextResumeVolume !== se.animeResumeVolume ||
      nextDescription !== se.description
    ) {
      await db
        .update(s.series)
        .set({
          animeNote: nextAnimeNote,
          animeResumeVolume: nextResumeVolume,
          description: nextDescription,
        })
        .where(eq(s.series.id, se.id));
      updated++;
    }
  }

  return { total: all.length, matched, updated };
}
