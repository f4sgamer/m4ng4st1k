import { fold, fuzzyScore } from "./text";

const ANILIST_URL = "https://graphql.anilist.co";

export const ANILIST_GENRE_TR: Record<string, string> = {
  Action: "Aksiyon",
  Adventure: "Macera",
  Comedy: "Komedi",
  Drama: "Dram",
  Ecchi: "Ecchi",
  Fantasy: "Fantastik",
  Horror: "Korku",
  "Mahou Shoujo": "Büyücü Kız",
  Mecha: "Mecha",
  Music: "Müzik",
  Mystery: "Gizem",
  Psychological: "Psikolojik",
  Romance: "Romantik",
  "Sci-Fi": "Bilim Kurgu",
  "Slice of Life": "Günlük Yaşam",
  Sports: "Spor",
  Supernatural: "Doğaüstü",
  Thriller: "Gerilim",
};

const TR_TO_ANILIST_GENRE: [RegExp, string][] = [
  [/\b(aksiyon|dovus|savas|shonen)\b/, "Action"],
  [/\b(macera|yolculuk)\b/, "Adventure"],
  [/\b(komedi|eglence|komik)\b/, "Comedy"],
  [/\b(dram|duygusal|huzun)\b/, "Drama"],
  [/\b(fantastik|buyu|isekai|ejderha|elf)\b/, "Fantasy"],
  [/\b(korku|vahset|karanlik|kanli|dehset)\b/, "Horror"],
  [/\b(gizem|dedektif|suc|polisiye)\b/, "Mystery"],
  [/\b(psikolojik|felsefi|zihin|akil)\b/, "Psychological"],
  [/\b(romantik|ask|sevgi|shoujo)\b/, "Romance"],
  [/\b(bilim kurgu|uzay|siberpunk|cyberpunk|gelecek|mecha)\b/, "Sci-Fi"],
  [/\b(gunluk yasam|sakin|rahat|huzur|sicak|slice of life)\b/, "Slice of Life"],
  [/\b(spor|futbol|basketbol|voleybol|boks|rekabet)\b/, "Sports"],
  [/\b(dogaustu|hayalet|vampir|iblis|ruh)\b/, "Supernatural"],
  [/\b(gerilim|hayatta kalma|thriller)\b/, "Thriller"],
];

export type AniListMangaItem = {
  id: number;
  titleRomaji: string;
  titleEnglish: string | null;
  status: "ongoing" | "completed" | "hiatus" | "upcoming" | "unknown";
  startYear: number | null;
  volumes: number | null;
  chapters: number | null;
  averageScore: number | null;
  genres: string[];
  coverUrl: string | null;
  siteUrl: string | null;
  description: string | null;
};

type RawAniMedia = {
  id: number;
  title?: { romaji?: string | null; english?: string | null } | null;
  status?: string | null;
  startDate?: { year?: number | null } | null;
  volumes?: number | null;
  chapters?: number | null;
  averageScore?: number | null;
  genres?: string[] | null;
  coverImage?: { large?: string | null } | null;
  siteUrl?: string | null;
  description?: string | null;
  isAdult?: boolean | null;
  format?: string | null;
  type?: string | null;
};

/** Yalnızca gerçek manga biçimleri (light novel / roman AniList'te de "MANGA" tipindedir, bu yüzden biçim ayrıca süzülür). */
export const MANGA_FORMATS = new Set(["MANGA", "ONE_SHOT"]);

function mapStatus(s: string | null | undefined): AniListMangaItem["status"] {
  if (s === "FINISHED") return "completed";
  if (s === "RELEASING") return "ongoing";
  if (s === "HIATUS") return "hiatus";
  if (s === "NOT_YET_RELEASED") return "upcoming";
  return "unknown";
}

function cleanDescription(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const plain = raw
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
  return plain ? plain.slice(0, 220) : null;
}

function mapMedia(m: RawAniMedia): AniListMangaItem | null {
  if (!m?.id || m.isAdult) return null;
  if (m.type && m.type !== "MANGA") return null;
  if (m.format && !MANGA_FORMATS.has(m.format)) return null;
  const romaji = m.title?.romaji?.trim() || m.title?.english?.trim();
  if (!romaji) return null;
  const cover = m.coverImage?.large?.trim() || null;
  const safeCover = cover && cover.startsWith("https://s4.anilist.co/") ? cover : null;
  const siteUrl = m.siteUrl && m.siteUrl.startsWith("https://anilist.co/") ? m.siteUrl : null;
  return {
    id: m.id,
    titleRomaji: romaji,
    titleEnglish: m.title?.english?.trim() || null,
    status: mapStatus(m.status),
    startYear: m.startDate?.year ?? null,
    volumes: m.volumes && m.volumes > 0 ? m.volumes : null,
    chapters: m.chapters && m.chapters > 0 ? m.chapters : null,
    averageScore: m.averageScore ?? null,
    genres: (m.genres ?? []).map((g) => ANILIST_GENRE_TR[g] ?? g).slice(0, 4),
    coverUrl: safeCover,
    siteUrl,
    description: cleanDescription(m.description),
  };
}

async function runAniListQuery<T>(query: string, variables: Record<string, unknown>, timeoutMs = 3500): Promise<T | null> {
  try {
    const res = await fetch(ANILIST_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: T };
    return json.data ?? null;
  } catch {
    return null;
  }
}

const DISCOVER_QUERY = `
query ($perPage: Int!, $sort: [MediaSort], $genre: String, $startGreater: FuzzyDateInt, $status: MediaStatus, $search: String) {
  Page(page: 1, perPage: $perPage) {
    media(
      type: MANGA
      format_in: [MANGA, ONE_SHOT]
      isAdult: false
      sort: $sort
      genre: $genre
      startDate_greater: $startGreater
      status: $status
      search: $search
    ) {
      id
      title { romaji english }
      status
      startDate { year }
      volumes
      chapters
      averageScore
      genres
      coverImage { large }
      siteUrl
      description(asHtml: false)
      isAdult
      format
    }
  }
}`;

export function detectAniListGenre(text: string): string | null {
  const f = fold(text);
  for (const [rx, genre] of TR_TO_ANILIST_GENRE) {
    if (rx.test(f)) return genre;
  }
  return null;
}

/**
 * Canlı AniList keşfi: hem güncel trend/yeni çıkan mangaları hem de kullanıcının
 * istediği tür veya anahtar kelimelere uygun güncel serileri dinamik olarak çeker.
 */
export async function fetchLiveAniListContext(
  userQuery: string,
  opts: { status?: "any" | "completed" | "ongoing" | "oneshot" } = {},
): Promise<AniListMangaItem[]> {
  const f = fold(userQuery);
  const genre = detectAniListGenre(userQuery);
  const currentYear = new Date().getUTCFullYear();
  const wantsRecent = /\b(yeni|guncel|son donem|bu yil|son yil|trend|populer|202[4-9]|203\d)\b/.test(f);
  const statusFilter =
    opts.status === "completed" ? "FINISHED" : opts.status === "ongoing" ? "RELEASING" : undefined;

  const queries: Promise<AniListMangaItem[]>[] = [];

  // 1. Güncel trend & yeni çıkan mangalar (yarın çıkacak serileri yakalamak için!)
  const recentVars: Record<string, unknown> = {
    perPage: 10,
    sort: wantsRecent ? ["TRENDING_DESC", "POPULARITY_DESC"] : ["TRENDING_DESC", "SCORE_DESC"],
    startGreater: (currentYear - 3) * 10000,
  };
  if (genre) recentVars.genre = genre;
  if (statusFilter) recentVars.status = statusFilter;

  queries.push(
    runAniListQuery<{ Page?: { media?: RawAniMedia[] } }>(DISCOVER_QUERY, recentVars).then((d) =>
      (d?.Page?.media ?? []).map(mapMedia).filter((x): x is AniListMangaItem => x !== null),
    ),
  );

  // 2. Tür eşleştiyse o türde yüksek puanlı seriler
  if (genre) {
    const genreVars: Record<string, unknown> = {
      perPage: 8,
      sort: ["SCORE_DESC", "POPULARITY_DESC"],
      genre,
    };
    if (statusFilter) genreVars.status = statusFilter;
    queries.push(
      runAniListQuery<{ Page?: { media?: RawAniMedia[] } }>(DISCOVER_QUERY, genreVars).then((d) =>
        (d?.Page?.media ?? []).map(mapMedia).filter((x): x is AniListMangaItem => x !== null),
      ),
    );
  }

  const results = await Promise.all(queries);
  const seen = new Set<number>();
  const merged: AniListMangaItem[] = [];
  for (const list of results) {
    for (const item of list) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged.slice(0, 14);
}

const MEDIA_FIELDS = `
      id
      title { romaji english native }
      synonyms
      type
      format
      status
      startDate { year }
      volumes
      chapters
      averageScore
      genres
      coverImage { large }
      siteUrl
      description(asHtml: false)
      isAdult`;

const LOOKUP_QUERY = `
query ($search: String!) {
  Page(page: 1, perPage: 5) {
    media(search: $search, type: MANGA, format_in: [MANGA, ONE_SHOT], isAdult: false, sort: SEARCH_MATCH) {
${MEDIA_FIELDS}
    }
  }
}`;

const IDENTIFY_QUERY = `
query ($search: String!) {
  Page(page: 1, perPage: 3) {
    media(search: $search, type: MANGA, format_in: [MANGA, ONE_SHOT], isAdult: false, sort: SEARCH_MATCH) {
${MEDIA_FIELDS}
      recommendations(sort: RATING_DESC, perPage: 10) {
        nodes {
          rating
          mediaRecommendation {
${MEDIA_FIELDS}
          }
        }
      }
    }
  }
}`;

type RawAniMediaFull = RawAniMedia & {
  title?: { romaji?: string | null; english?: string | null; native?: string | null } | null;
  synonyms?: string[] | null;
  recommendations?: { nodes?: { rating?: number | null; mediaRecommendation?: RawAniMediaFull | null }[] | null } | null;
};

function mediaNames(m: RawAniMediaFull): string[] {
  return [m.title?.romaji, m.title?.english, ...(m.synonyms ?? [])]
    .map((x) => x?.trim() ?? "")
    .filter((x) => x.length >= 2);
}

/**
 * Bir sorgunun AniList sonucuyla gerçekten aynı eser olup olmadığını sıkı biçimde ölçer.
 * (AniList "SEARCH_MATCH" her zaman bir şey döndürür; uydurma başlıkların gerçek bir seriye
 * yapışmasını önlemek için ad benzerliği ayrıca doğrulanır.)
 */
export function aniListNameMatches(query: string, names: string[]): boolean {
  const q = fold(query);
  if (q.length < 2) return false;
  for (const n of names) {
    const f = fold(n);
    if (!f) continue;
    if (f === q) return true;
    if (Math.min(f.length, q.length) >= 5 && (` ${f} `.includes(` ${q} `) || ` ${q} `.includes(` ${f} `))) {
      const ratio = Math.min(f.length, q.length) / Math.max(f.length, q.length);
      if (ratio >= 0.45) return true;
    }
    if (Math.min(f.length, q.length) >= 5 && fuzzyScore(q, f) >= 0.82) return true;
  }
  return false;
}

export type AniListVerifyResult =
  | { status: "found"; item: AniListMangaItem }
  | { status: "not_found" }
  | { status: "unavailable" };

/**
 * Önerilen başlığın AniList'te gerçekten var olan bir MANGA (light novel / anime değil) olduğunu doğrular.
 * Ağ hatasında "unavailable" döner ki geçici kesintide tüm öneriler silinmesin.
 */
export async function verifyAniListManga(title: string, altTitle?: string | null): Promise<AniListVerifyResult> {
  const candidates = [...new Set([altTitle, title].map((s) => s?.trim()).filter((s): s is string => Boolean(s && s.length >= 2)))];
  let reachable = false;
  for (const q of candidates) {
    const data = await runAniListQuery<{ Page?: { media?: RawAniMediaFull[] } }>(LOOKUP_QUERY, { search: q }, 3000);
    if (!data) continue;
    reachable = true;
    for (const raw of data.Page?.media ?? []) {
      const allNames = mediaNames(raw);
      if (!candidates.some((c) => aniListNameMatches(c, allNames))) continue;
      const item = mapMedia(raw);
      if (item) return { status: "found", item };
    }
  }
  return reachable ? { status: "not_found" } : { status: "unavailable" };
}

/** Geriye dönük uyumluluk: doğrulanmış AniList manga kaydını veya null döndürür. */
export async function lookupAniListManga(title: string, altTitle?: string | null): Promise<AniListMangaItem | null> {
  const r = await verifyAniListManga(title, altTitle);
  return r.status === "found" ? r.item : null;
}

export type IdentifiedManga = {
  item: AniListMangaItem;
  /** AniList topluluğunun bu manga için en yüksek puanladığı benzer MANGALAR */
  similar: AniListMangaItem[];
};

/**
 * Kullanıcının adını verdiği mangayı (Türkçe/İngilizce/Romaji adlarından biriyle) AniList'te tanır
 * ve topluluk onaylı benzer manga listesini getirir. Tanınamazsa null.
 */
export async function identifyAniListManga(names: string[]): Promise<IdentifiedManga | null> {
  const unique = [...new Set(names.map((n) => n.trim()).filter((n) => n.length >= 2))].slice(0, 3);
  for (const q of unique) {
    const data = await runAniListQuery<{ Page?: { media?: RawAniMediaFull[] } }>(IDENTIFY_QUERY, { search: q }, 3500);
    for (const raw of data?.Page?.media ?? []) {
      if (!unique.some((n) => aniListNameMatches(n, mediaNames(raw)))) continue;
      const item = mapMedia(raw);
      if (!item) continue;
      const similar: AniListMangaItem[] = [];
      for (const node of raw.recommendations?.nodes ?? []) {
        if (!node?.mediaRecommendation || (node.rating ?? 0) <= 0) continue;
        const rec = mapMedia(node.mediaRecommendation);
        if (rec && rec.id !== item.id) similar.push(rec);
      }
      return { item, similar: similar.slice(0, 8) };
    }
  }
  return null;
}
