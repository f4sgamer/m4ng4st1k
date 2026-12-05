import { eq, inArray, sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import * as s from "@/db/schema";
import { fold, slugify } from "@/lib/text";
import { composeSeriesDescription, NO_ANIME_NOTE, resolveAnimeGuide } from "./anime-guides";
import { seriesKey } from "./parse";

const ANILIST_URL = "https://graphql.anilist.co";

const GENRE_MAP: Record<string, string> = {
  Action: "Aksiyon",
  Adventure: "Macera",
  Comedy: "Komedi",
  Drama: "Dram",
  Fantasy: "Fantastik",
  Horror: "Korku",
  Mystery: "Gizem",
  Psychological: "Psikolojik",
  Romance: "Romantik",
  "Sci-Fi": "Bilim Kurgu",
  "Slice of Life": "Günlük Yaşam",
  Sports: "Spor",
  Supernatural: "Doğaüstü",
  Thriller: "Gerilim",
};

type AniRelationEdge = {
  relationType?: string | null;
  node?: {
    type?: string | null;
    format?: string | null;
    status?: string | null;
  } | null;
};

type AniMedia = {
  id: number;
  title: { romaji?: string | null; english?: string | null };
  synonyms?: string[] | null;
  status?: "FINISHED" | "RELEASING" | "HIATUS" | "CANCELLED" | "NOT_YET_RELEASED" | null;
  volumes?: number | null;
  genres?: string[] | null;
  relations?: { edges?: AniRelationEdge[] | null } | null;
};

const QUERY = `
query ($search: String!) {
  Page(page: 1, perPage: 3) {
    media(search: $search, type: MANGA, sort: SEARCH_MATCH) {
      id
      title { romaji english }
      synonyms
      status
      volumes
      genres
      relations {
        edges {
          relationType
          node { type format status }
        }
      }
    }
  }
}`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** İki seri başlığı arasında güvenli eşleşme kontrolü (yanlış AniList eşleşmesini önler). */
export function matchesAniListTitle(localTitles: string[], media: AniMedia): boolean {
  const localKeys = localTitles.map(seriesKey).filter((k) => k.length >= 3);
  const remoteRaw = [media.title?.romaji, media.title?.english, ...(media.synonyms ?? [])].filter(
    (x): x is string => Boolean(x && x.trim()),
  );
  const remoteKeys = remoteRaw.map(seriesKey).filter((k) => k.length >= 3);
  for (const lk of localKeys) {
    for (const rk of remoteKeys) {
      if (lk === rk) return true;
      if (lk.length >= 6 && rk.length >= 6 && (lk.startsWith(rk) || rk.startsWith(lk))) return true;
      // Token örtüşmesi (en az %75 ortak kelime)
      const lt = new Set(lk.split(" ").filter((w) => w.length >= 2));
      const rt = new Set(rk.split(" ").filter((w) => w.length >= 2));
      if (lt.size >= 2 && rt.size >= 2) {
        let hit = 0;
        for (const w of lt) if (rt.has(w)) hit++;
        const ratio = hit / Math.max(lt.size, rt.size);
        if (ratio >= 0.75) return true;
      }
    }
  }
  return false;
}

export function mapAniListStatus(st: AniMedia["status"]): "completed" | "ongoing" | "hiatus" | null {
  if (st === "FINISHED") return "completed";
  if (st === "RELEASING") return "ongoing";
  if (st === "HIATUS") return "hiatus";
  return null;
}

/** AniList ilişkilerinde anime uyarlaması veya hafif roman kaynağı yoksa doğrudan "animesi yok" olduğunu doğrular. */
export function hasConfirmedNoAnime(media: AniMedia): boolean {
  const edges = media.relations?.edges;
  if (!edges) return false;
  const hasAnime = edges.some((e) => e.node?.type === "ANIME");
  const hasNovelSource = edges.some(
    (e) => e.relationType === "SOURCE" && e.node?.format === "NOVEL",
  );
  return !hasAnime && !hasNovelSource;
}

async function queryAniList(search: string): Promise<AniMedia[]> {
  const res = await fetch(ANILIST_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: QUERY, variables: { search } }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return [];
  const json = (await res.json()) as { data?: { Page?: { media?: AniMedia[] } } };
  return json.data?.Page?.media ?? [];
}

/**
 * Yeni eklenen veya tür / Japonya durum bilgisi eksik serileri AniList üzerinden
 * otomatik zenginleştirir ve Türkiye tamamlanma durumlarını günceller.
 */
export async function syncCatalogMetadata(budget = 30): Promise<{ enriched: number; statusUpdated: number }> {
  const db = await getDb();
  let enriched = 0;

  if (budget > 0) {
    const missing = await rows<{
      id: number;
      slug: string;
      title: string;
      aliases: string[];
      description: string | null;
      animeNote: string | null;
      jpStatus: string | null;
      jpVolumes: number | null;
      genreCount: number;
    }>(sql`
      SELECT s.id, s.slug, s.title, s.aliases, s.description, s.anime_note AS "animeNote",
             s.jp_status::text AS "jpStatus", s.jp_volumes AS "jpVolumes",
             (SELECT count(*)::int FROM series_genres sg WHERE sg.series_id = s.id) AS "genreCount"
      FROM series s
      JOIN publishers p ON p.id = s.publisher_id AND p.allowed
      WHERE s.edited_by_admin = false
        AND (s.jp_status IS NULL OR (s.jp_status = 'completed' AND s.jp_volumes IS NULL)
             OR s.anime_note IS NULL
             OR NOT EXISTS (SELECT 1 FROM series_genres sg WHERE sg.series_id = s.id))
      ORDER BY s.id DESC, s.popularity DESC
      LIMIT ${budget}`);

    const allTurkishGenres = [...new Set(Object.values(GENRE_MAP))];
    await db
      .insert(s.genres)
      .values(allTurkishGenres.map((name) => ({ name, slug: slugify(name) })))
      .onConflictDoNothing();
    const genreIds = new Map(
      (await db.select().from(s.genres).where(inArray(s.genres.name, allTurkishGenres))).map((g) => [g.name, g.id]),
    );

    for (const se of missing) {
      try {
        const cleanQuery = se.title
          .replace(/\s*[:\-–/]\s*.*$/, "")
          .replace(/\s*\([^)]*\)\s*/g, " ")
          .trim();
        const candidates = await queryAniList(cleanQuery || se.title);
        const match = candidates.find((m) => matchesAniListTitle([se.title, ...se.aliases], m));
        if (match) {
          const jpStatus = mapAniListStatus(match.status);
          const jpVolumes = typeof match.volumes === "number" && match.volumes > 0 ? match.volumes : null;

          // İngilizce/Romaji alternatif başlıkları arama ve haber eşleştirmesi için alias listesine ekle
          const extraAliases = [match.title.english, match.title.romaji].filter(
            (x): x is string => Boolean(x && x.trim() && fold(x) !== fold(se.title)),
          );
          const mergedAliases = [...new Set([...se.aliases, ...extraAliases])].slice(0, 12);

          let nextAnimeNote = se.animeNote;
          let nextDescription = se.description;
          if (!nextAnimeNote && !resolveAnimeGuide(se) && hasConfirmedNoAnime(match)) {
            nextAnimeNote = NO_ANIME_NOTE;
            nextDescription = composeSeriesDescription(se.description, {
              status: "none",
              animeNote: NO_ANIME_NOTE,
              animeResumeVolume: null,
              descriptionAnimeSentence: NO_ANIME_NOTE,
            });
          }

          await db
            .update(s.series)
            .set({
              jpStatus: jpStatus ?? (se.jpStatus as "completed" | "ongoing" | "hiatus" | null),
              jpVolumes: jpVolumes ?? se.jpVolumes,
              aliases: mergedAliases,
              animeNote: nextAnimeNote,
              description: nextDescription,
            })
            .where(eq(s.series.id, se.id));

          if (se.genreCount === 0 && match.genres?.length) {
            const trGenres = match.genres
              .map((g) => GENRE_MAP[g])
              .filter((g): g is string => Boolean(g && genreIds.has(g)))
              .slice(0, 4);
            if (trGenres.length) {
              await db
                .insert(s.seriesGenres)
                .values(trGenres.map((g) => ({ seriesId: se.id, genreId: genreIds.get(g)! })))
                .onConflictDoNothing();
            }
          }
          enriched++;
        }
      } catch (e) {
        console.error(`AniList zenginleştirme atlandı (${se.title}):`, e instanceof Error ? e.message : e);
      }
      await sleep(750);
    }
  }

  // Türkiye yayın durumunu Japonya cilt sayısı ve mevcut TR cilt sayısına göre otomatik eşitle
  const promoted = await rows<{ id: number }>(sql`
    UPDATE series s SET status = 'completed'
    WHERE s.edited_by_admin = false
      AND s.status <> 'completed'
      AND s.jp_status = 'completed'
      AND s.jp_volumes IS NOT NULL
      AND s.jp_volumes >= 1
      AND (SELECT count(DISTINCT v.number) FROM volumes v WHERE v.series_id = s.id) >= s.jp_volumes
    RETURNING s.id`);

  const corrected = await rows<{ id: number }>(sql`
    UPDATE series s SET status = 'ongoing'
    WHERE s.edited_by_admin = false
      AND s.status = 'completed'
      AND (
        s.jp_status = 'ongoing'
        OR (s.jp_volumes IS NOT NULL AND s.jp_volumes > (SELECT count(DISTINCT v.number) FROM volumes v WHERE v.series_id = s.id))
      )
    RETURNING s.id`);

  return { enriched, statusUpdated: promoted.length + corrected.length };
}
