import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import * as s from "@/db/schema";
import { SHELF_ORDER } from "@/lib/shelf";
import { fold, slugify } from "@/lib/text";
import { applyGenres } from "./genres";
import { contains, parseTitle, publisherKey, resolveKnownSeries, seriesKey, similarity } from "./parse";
import { matchAll, removeEmpty } from "./run";
import { applyShelves, fillTones } from "./shelves";
import { downloadCovers } from "./covers";
import { mapAniListStatus, matchesAniListTitle, syncCatalogMetadata } from "./catalog-sync";
import { dropPublisher, MIXED_CATALOG_KEYS } from "./stores";

export type AiProvider = "auto" | "builtin" | "gemini" | "openai";
export type AiEngineUsed = "builtin" | "gemini" | "openai";

export type AiSettingsData = {
  autoEnabled: boolean;
  autoCreatePages: boolean;
  autoRejectNonManga: boolean;
  provider: AiProvider;
  model: string | null;
  apiKey: string | null;
  apiBaseUrl: string | null;
  minConfidence: number;
  batchLimit: number;
  lastRunAt: Date | null;
  lastRunSummary: string | null;
};

export type PendingListingInput = {
  id: number;
  storeId: number;
  storeName: string;
  catalogOnly: boolean;
  /** Mağazanın bağdaştırıcı anahtarı (karışık katalog kontrolü için). */
  adapterKey?: string | null;
  title: string;
  author: string | null;
  publisherId: number;
  publisherName: string;
  isbn: string | null;
  coverUrl: string | null;
  releaseDate: string | null;
  price: number;
  isPreorder: boolean;
};

export type CatalogSeriesInfo = {
  id: number;
  slug: string;
  title: string;
  aliases: string[];
  publisherId: number;
  author: string | null;
  shelf: string | null;
};

export type CatalogVolumeInfo = {
  id: number;
  seriesId: number;
  number: number;
  label: string | null;
  slug: string;
  isbn: string | null;
};

export type AiDecision =
  | { kind: "match_volume"; volumeId: number; confidence: number; reason: string }
  | {
      kind: "create_volume";
      seriesId: number;
      volumeNumber: number;
      label: string | null;
      editionTag: string | null;
      confidence: number;
      reason: string;
    }
  | {
      kind: "create_series";
      seriesTitle: string;
      aliases: string[];
      author: string | null;
      volumeNumber: number | null;
      label: string | null;
      editionTag: string | null;
      shelf: string | null;
      genres: string[];
      description: string | null;
      confidence: number;
      reason: string;
    }
  | { kind: "reject"; confidence: number; reason: string }
  | { kind: "skip"; confidence: number; reason: string };

export type AiRunStats = {
  processed: number;
  matched: number;
  createdVolumes: number;
  createdSeries: number;
  rejected: number;
  skipped: number;
  engine: AiEngineUsed;
  summary: string;
};

/** Yalnızca veya ağırlıklı manga basan yayınevleri (yeni seri açmada yüksek güven). */
const MANGA_EXCLUSIVE_PUBLISHERS = new Set(
  [
    "Gerekli Şeyler",
    "Marmara Çizgi",
    "Akıl Çelen",
    "Kayıp Kıta",
    "Komikşeyler",
    "Athica",
    "Tekinmanga",
    "Kurukafa",
    "Tokyo Manga",
    "Beta Byou",
    "Otto Manga",
    "Senpai",
    "Yuzu",
  ].map(publisherKey),
);

/** Karma yayınevlerinde yalnızca manga olduğu kesin başlıklar (run.ts ile uyumlu). */
const MIXED_PUBLISHER_ONLY = new Map(
  Object.entries({
    "Desen Yayınları": /^yalınayak gen(?! - bitmeyen savaş \()/i,
    "Hayalperest Kitap": /apple black|hammer|t[ıi]tank[iı]ng|clock str/i,
    "Yordam Kitap": /manga/i,
    "Everest Yayınları": /manga/i,
    "Aba Yayınları": /manga/i,
    "Aile Yayınları": /manga/i,
    "Eksik Parça Yayınları": /zombie makeout/i,
    "Jbc Yayıncılık": /ronin/i,
    "Remzi Kitabevi": /manga/i,
    "Süpersonik Komiks": /bulutların|great trailers|horti|mamiya|ojojojo/i,
  }).map(([k, v]) => [publisherKey(k), v]),
);

const W = "a-zçğıöşüA-ZÇĞIİÖŞÜ";
const tw = (pattern: string) => new RegExp(`(?<![${W}])(?:${pattern})(?![${W}])`, "iu");

const EDITION_PATTERNS: [RegExp, string][] = [
  [tw("s[oö]mizli|[sş][oö]mizli"), "Şömizli"],
  [tw("sert\\s+kapak(?:l[ıi])?"), "Sert Kapak"],
  [tw("bez\\s+cilt(?:li)?|bez\\s+bask[ıi]"), "Bez Ciltli"],
  [tw("deluxe(?:\\s+edition|\\s+bask[ıi])?"), "Deluxe"],
  [tw("[oö]zel\\s+(?:bask[ıi]|edisyon|kapak)|limited(?:\\s+edition)?"), "Özel Baskı"],
  [tw("(?:varyant|variant)(?:\\s+kapak)?"), "Varyant Kapak"],
  [tw("koleksiyon(?:\\s+bask[ıi]s?[ıi]?)?"), "Koleksiyon"],
  [tw("renkli(?:\\s+bask[ıi])?"), "Renkli"],
  [tw("ku[sş]e(?:\\s+ka[gğ][ıi]t)?"), "Kuşe Baskı"],
  [tw("ciltli"), "Ciltli"],
];

const PREORDER_RE = tw("[oö]n\\s*sipari[sş]|pre[\\s-]*order");
const PREORDER_STRIP_RE = new RegExp(`(?<![${W}])(?:[oö]n\\s*sipari[sş]|pre[\\s-]*order)(?![${W}])\\s*[-–:|]*`, "giu");

const MERCH_RE =
  /\b(figur|figür|anahtarlik|rozet|kupa|bardak|tisort|t-shirt|poster|canta|kolye|bileklik|sticker|cikartma|ayrac|takvim|ajanda|defter|kalemlik|puzzle|yapboz|pelus|kart oyunu|bloknot)\b/;
const NON_MANGA_BOOK_RE =
  /\b(art ?book|sanat kitabi|light novel|novel|roman|boyama|cizmeyi|cizin|nasil cizilir|cizim kitabi|ansiklopedi|ders kitabi|test kitabi|masal kitabi|siir kitabi|biyografi|fasikul|dergi)\b/;
const BOX_SET_RE =
  /\b(kutulu|box ?set|manga seti|seti|set|takim)\b|\bbir arada\b|\b\d+\s*(?:kitap|cilt)\s*(?:bir|set|takim)\b/;
const MULTI_RANGE_RE = /(?<![\d.,])(\d{1,3})\s*[-–]\s*(\d{1,3})\s*\.?\s*(?:cilt|kitap)(?![a-zçğıöşü])/iu;
const WESTERN_COMIC_RE =
  /\b(batman|superman|spider ?man|orumcek adam|avengers|x ?men|deadpool|wolverine|iron man|hulk|thor|joker|harley quinn|walking dead|yuruyen oluler|sandman|watchmen|hellboy|sin city|spawn|invincible|asteriks|red kit|lucky luke|tenten|zagor|tex|dylan dog|martin mystere|mister no|tommiks|teksas|garfield|peanuts|rick and morty|esrarengiz kasaba|gravity falls|star wars|yildiz savaslari|marvel comics|dc comics|conan|witcher|sirinler|minik gotham|black hammer|paper girls|lady killer|miraculous|dark souls)\b/;

const ANILIST_URL = "https://graphql.anilist.co";
const ANILIST_VERIFY_QUERY = `
query ($search: String!) {
  Page(page: 1, perPage: 3) {
    media(search: $search, type: MANGA, sort: SEARCH_MATCH) {
      id
      title { romaji english }
      synonyms
      status
      volumes
      genres
    }
  }
}`;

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

const VALID_SHELVES = new Set(SHELF_ORDER);

const titleCaseTr = (n: string) =>
  n === n.toLocaleUpperCase("tr-TR")
    ? n
        .toLocaleLowerCase("tr-TR")
        .replace(/(^|\s)(\S)/g, (_, a: string, b: string) => a + b.toLocaleUpperCase("tr-TR"))
    : n;

/** Başlıktaki özel baskı / kapak varyantı etiketini ayıklar. */
export function extractEditionTag(rawTitle: string): { baseTitle: string; editionTag: string | null } {
  let working = rawTitle;
  const tags: string[] = [];
  for (const [re, label] of EDITION_PATTERNS) {
    if (re.test(working)) {
      tags.push(label);
      working = working.replace(re, " ");
    }
  }
  const cleaned = working
    .replace(/\(\s*[-–/:,]*\s*\)/g, " ")
    .replace(/\s*[-–/:,]+\s*$/g, "")
    .replace(/^\s*[-–/:,]+\s*/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return {
    baseTitle: cleaned || rawTitle.trim(),
    editionTag: tags.length ? [...new Set(tags)].slice(0, 2).join(" · ") : null,
  };
}

/** Mağaza gürültülerini ("Ön Sipariş", yayınevi eki, köşeli parantez vb.) temizler. */
export function cleanListingTitle(
  rawTitle: string,
  rawPublisher: string | null,
): { cleaned: string; editionTag: string | null; isPreorder: boolean } {
  const isPreorder = PREORDER_RE.test(rawTitle);
  let t = rawTitle
    .replace(/\[[^\]]*\]/g, " ")
    .replace(PREORDER_STRIP_RE, " ")
    .replace(/\(\s*(?:t[uü]rk[cç]e|manga|2\.\s*hamur[^)]*|ana\s*kapak[^)]*)\s*\)/giu, " ")
    .replace(/\s*-\s*2\.\s*hamur.*$/iu, "")
    .replace(/\s+/g, " ")
    .trim();
  t = dropPublisher(t, rawPublisher) ?? t;
  const { baseTitle, editionTag } = extractEditionTag(t);
  return {
    cleaned: titleCaseTr(baseTitle.replace(/\s+/g, " ").trim()),
    editionTag,
    isPreorder,
  };
}

/** Ürün başlığının manga dışı (kırtasiye, roman, Batı çizgi romanı, kutulu set) olup olmadığını belirler. */
export function detectNonManga(rawTitle: string, rawPublisher: string | null): string | null {
  const f = fold(rawTitle);
  if (rawPublisher) {
    const pk = publisherKey(rawPublisher);
    const onlyRe = MIXED_PUBLISHER_ONLY.get(pk);
    if (onlyRe && !onlyRe.test(rawTitle)) {
      return `Karma yayınevi (${rawPublisher}) manga dışı kitap`;
    }
  }
  if (MERCH_RE.test(f)) return "Manga dışı ürün (kırtasiye / aksesuar / figür)";
  if (NON_MANGA_BOOK_RE.test(f)) return "Manga dışı kitap türü (roman / artbook / çizim / boyama)";
  // "Görevimiz Hijyen - Süper Kızlar Takımı 1" gibi başlıklarda "takımı" geçebilir; gerçek set kalıplarını ayırt et.
  if (BOX_SET_RE.test(f) && !/\btakimi\b/.test(f)) {
    return "Çoklu cilt / kutulu set (tekil cilt değil)";
  }
  const rangeMatch = MULTI_RANGE_RE.exec(rawTitle);
  if (rangeMatch && Number(rangeMatch[2]) - Number(rangeMatch[1]) >= 2) {
    return "Çoklu cilt seti (3+ cilt bir arada)";
  }
  if (WESTERN_COMIC_RE.test(f) && !f.includes("manga")) {
    return "Batı çizgi romanı (manga değil)";
  }
  return null;
}

/** İki metin arasında kelime bazlı örtüşme oranı (0..1). */
export function tokenOverlap(a: string, b: string): number {
  const tok = (x: string) =>
    new Set(
      fold(x)
        .split(" ")
        .filter((w) => w.length >= 2),
    );
  const ta = tok(a);
  const tb = tok(b);
  if (!ta.size || !tb.size) return 0;
  let hit = 0;
  for (const w of ta) if (tb.has(w)) hit++;
  return hit / Math.min(ta.size, tb.size);
}

/** Alt başlığı ayırarak ana seri adını çıkarır ("One Piece - Wano Ülkesi" -> "One Piece"). */
function primaryTitlePart(t: string): string {
  return t.split(/\s*(?::|\/|\s+[-–]\s+)\s*/)[0]?.trim() || t.trim();
}

export type SeriesCandidate = {
  series: CatalogSeriesInfo;
  score: number;
  volumes: CatalogVolumeInfo[];
};

/** Katalogdaki en yakın seri adaylarını puanlayıp sıralar (aynı yayınevi öncelikli). */
export function rankSeriesCandidates(
  cleanedTitle: string,
  parsedSeries: string,
  parsedAliases: string[],
  publisherId: number,
  author: string | null,
  allSeries: CatalogSeriesInfo[],
  volumesBySeries: Map<number, CatalogVolumeInfo[]>,
): SeriesCandidate[] {
  const probeNames = [
    ...new Set([parsedSeries, ...parsedAliases, primaryTitlePart(parsedSeries), primaryTitlePart(cleanedTitle)].filter((x) => x.length >= 2)),
  ];
  const scored: SeriesCandidate[] = [];

  for (const se of allSeries) {
    if (se.publisherId !== publisherId) continue;
    const pool = [se.title, ...se.aliases, primaryTitlePart(se.title)].filter((x) => x.length >= 2);
    let best = 0;
    for (const a of pool) {
      const ka = seriesKey(a);
      for (const b of probeNames) {
        const kb = seriesKey(b);
        if (!ka || !kb) continue;
        if (ka === kb) {
          best = Math.max(best, 0.98);
          continue;
        }
        const sim = similarity(a, b);
        if (sim > best) best = sim;
        if (contains(a, b)) {
          const overlap = tokenOverlap(a, b);
          best = Math.max(best, overlap >= 0.9 ? 0.86 : 0.76);
        }
      }
    }
    if (best >= 0.7 && author && se.author && similarity(author, se.author) > 0.8) {
      best = Math.min(0.97, best + 0.08);
    }
    if (best >= 0.65) {
      scored.push({ series: se, score: Number(best.toFixed(3)), volumes: volumesBySeries.get(se.id) ?? [] });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, 5);
}

type AniListVerification = {
  matched: boolean;
  aliases: string[];
  genres: string[];
  jpStatus: "completed" | "ongoing" | "hiatus" | null;
  jpVolumes: number | null;
};

async function verifyMangaOnAniList(seriesTitle: string): Promise<AniListVerification> {
  const cleanQuery = primaryTitlePart(seriesTitle).replace(/\([^)]*\)/g, " ").trim();
  if (cleanQuery.length < 2) return { matched: false, aliases: [], genres: [], jpStatus: null, jpVolumes: null };
  try {
    const res = await fetch(ANILIST_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query: ANILIST_VERIFY_QUERY, variables: { search: cleanQuery } }),
      signal: AbortSignal.timeout(7_000),
    });
    if (!res.ok) return { matched: false, aliases: [], genres: [], jpStatus: null, jpVolumes: null };
    const json = (await res.json()) as {
      data?: {
        Page?: {
          media?: {
            id: number;
            title: { romaji?: string | null; english?: string | null };
            synonyms?: string[] | null;
            status?: "FINISHED" | "RELEASING" | "HIATUS" | "CANCELLED" | "NOT_YET_RELEASED" | null;
            volumes?: number | null;
            genres?: string[] | null;
          }[];
        };
      };
    };
    const list = json.data?.Page?.media ?? [];
    const hit = list.find((m) => matchesAniListTitle([seriesTitle, cleanQuery], m));
    if (!hit) return { matched: false, aliases: [], genres: [], jpStatus: null, jpVolumes: null };
    const aliases = [hit.title.english, hit.title.romaji].filter(
      (x): x is string => Boolean(x && x.trim() && fold(x) !== fold(seriesTitle)),
    );
    const genres = (hit.genres ?? [])
      .map((g) => GENRE_MAP[g])
      .filter((g): g is string => Boolean(g))
      .slice(0, 4);
    return {
      matched: true,
      aliases: [...new Set(aliases)],
      genres: [...new Set(genres)],
      jpStatus: mapAniListStatus(hit.status),
      jpVolumes: typeof hit.volumes === "number" && hit.volumes > 0 ? hit.volumes : null,
    };
  } catch {
    return { matched: false, aliases: [], genres: [], jpStatus: null, jpVolumes: null };
  }
}

/**
 * Yerleşik Akıllı AI Karar Motoru (API anahtarı olmadan her zaman çalışır).
 * Saf fonksiyon olarak dışa aktarılır (birim testlerde doğrudan doğrulanabilir).
 */
export function decideBuiltIn(
  item: PendingListingInput,
  ctx: {
    volumeByIsbn: Map<string, number>;
    allSeries: CatalogSeriesInfo[];
    volumesBySeries: Map<number, CatalogVolumeInfo[]>;
    avgPriceByVolume: Map<number, number>;
    aniList?: AniListVerification | null;
  },
  opts: { autoCreatePages: boolean; autoRejectNonManga: boolean; minConfidence: number },
): AiDecision {
  // 1. Kesin ISBN eşleşmesi
  if (item.isbn) {
    const vid = ctx.volumeByIsbn.get(item.isbn);
    if (vid) {
      return { kind: "match_volume", volumeId: vid, confidence: 1, reason: "ISBN barkodu katalogdaki ciltle birebir eşleşti" };
    }
  }

  // 2. Manga dışı ürün tespiti
  const nonMangaReason = detectNonManga(item.title, item.publisherName);
  if (nonMangaReason) {
    if (opts.autoRejectNonManga) {
      return { kind: "reject", confidence: 0.96, reason: nonMangaReason };
    }
    return { kind: "skip", confidence: 0.5, reason: `${nonMangaReason} (otomatik gizleme kapalı)` };
  }

  // 3. Temiz başlık & özel baskı ayrıştırma
  const { cleaned, editionTag } = cleanListingTitle(item.title, item.publisherName);
  const parsed = parseTitle(cleaned);
  const cleanSeries = parsed.series.trim();
  if (fold(cleanSeries).length < 2) {
    return { kind: "skip", confidence: 0.3, reason: "Başlıktan geçerli seri adı çıkarılamadı" };
  }

  const candidates = rankSeriesCandidates(
    cleaned,
    cleanSeries,
    parsed.aliases,
    item.publisherId,
    item.author,
    ctx.allSeries,
    ctx.volumesBySeries,
  );
  const top = candidates[0];
  const second = candidates[1];

  // 4. Özel baskı / varyant kapak ürünleri — kendi özel sayfasına bağla veya aç
  if (editionTag) {
    const baseTitle = top && top.score >= 0.85 ? top.series.title : cleanSeries;
    const editionSeriesTitle = `${baseTitle} (${editionTag})`;
    const edKey = seriesKey(editionSeriesTitle);
    const existingEdSeries = ctx.allSeries.find(
      (se) => se.publisherId === item.publisherId && seriesKey(se.title) === edKey,
    );
    if (existingEdSeries) {
      const vols = ctx.volumesBySeries.get(existingEdSeries.id) ?? [];
      const targetNum = parsed.number ?? 0;
      const existingVol = vols.find((v) => v.number === targetNum);
      if (existingVol) {
        return {
          kind: "match_volume",
          volumeId: existingVol.id,
          confidence: 0.94,
          reason: `Özel baskı (${editionTag}) mevcut özel baskı sayfasıyla eşleştirildi`,
        };
      }
      return {
        kind: "create_volume",
        seriesId: existingEdSeries.id,
        volumeNumber: targetNum,
        label: parsed.label,
        editionTag,
        confidence: 0.92,
        reason: `Özel baskı (${editionTag}) serisine yeni cilt sayfası açıldı`,
      };
    }

    if (opts.autoCreatePages) {
      const trusted =
        Boolean(top && top.score >= 0.84) ||
        MANGA_EXCLUSIVE_PUBLISHERS.has(publisherKey(item.publisherName)) ||
        Boolean(ctx.aniList?.matched);
      if (trusted) {
        return {
          kind: "create_series",
          seriesTitle: editionSeriesTitle,
          aliases: [...new Set([baseTitle, ...parsed.aliases, ...(ctx.aniList?.aliases ?? [])])].slice(0, 8),
          author: item.author ?? top?.series.author ?? null,
          volumeNumber: parsed.number,
          label: parsed.label,
          editionTag,
          shelf: top?.series.shelf ?? null,
          genres: ctx.aniList?.genres ?? [],
          description: null,
          confidence: 0.9,
          reason: `${editionTag} özel baskısı için ayrı seri ve cilt sayfası açıldı`,
        };
      }
    }
    return { kind: "skip", confidence: 0.65, reason: `Özel baskı (${editionTag}) doğrulama bekliyor` };
  }

  // 5. Mevcut seriye güçlü eşleşme
  const clearLead = !second || top.score - second.score >= 0.08 || top.score >= 0.94;
  if (top && top.score >= Math.max(0.82, opts.minConfidence) && clearLead) {
    const targetNum = parsed.number;
    if (targetNum !== null) {
      const existingVol = top.volumes.find((v) => v.number === targetNum);
      if (existingVol) {
        const avg = ctx.avgPriceByVolume.get(existingVol.id);
        if (avg && (item.price > avg * 2.4 || item.price < avg * 0.32)) {
          return {
            kind: "skip",
            confidence: 0.6,
            reason: `Fiyat ortalama (${Math.round(avg / 100)} TL) ile çok farklı — set veya özel baskı olabilir`,
          };
        }
        return {
          kind: "match_volume",
          volumeId: existingVol.id,
          confidence: top.score,
          reason: `“${top.series.title}” ${parsed.label ?? `${targetNum}. cilt`} ile eşleştirildi`,
        };
      }
      return {
        kind: "create_volume",
        seriesId: top.series.id,
        volumeNumber: targetNum,
        label: parsed.label,
        editionTag: null,
        confidence: top.score,
        reason: `“${top.series.title}” serisine ${parsed.label ?? `${targetNum}. cilt`} için yeni sayfa açıldı`,
      };
    }

    // Cilt numarası yoksa: tek ciltli mevcut seriyle eşleştir ya da yan hikâye/tek cilt aç
    const tekCilt = top.volumes.find((v) => v.number === 0);
    if (tekCilt && seriesKey(cleanSeries) === seriesKey(top.series.title)) {
      return {
        kind: "match_volume",
        volumeId: tekCilt.id,
        confidence: top.score,
        reason: `Tek ciltlik “${top.series.title}” sayfasıyla eşleştirildi`,
      };
    }
    // Alt başlıklı spin-off / kısa öykü ("Death Note Kısa Öyküler" gibi)
    if (opts.autoCreatePages && fold(cleanSeries).length > fold(top.series.title).length + 3) {
      return {
        kind: "create_series",
        seriesTitle: cleanSeries,
        aliases: [...new Set([...parsed.aliases, ...(ctx.aniList?.aliases ?? [])])].slice(0, 8),
        author: item.author ?? top.series.author ?? null,
        volumeNumber: 0,
        label: null,
        editionTag: null,
        shelf: top.series.shelf ?? null,
        genres: ctx.aniList?.genres ?? [],
        description: null,
        confidence: 0.84,
        reason: `“${cleanSeries}” bağımsız tek cilt / yan hikâye olarak özel sayfa açıldı`,
      };
    }
  }

  // 6. Katalogda olmayan yeni manga serisi → otomatik özel sayfa aç
  if (opts.autoCreatePages) {
    const isExclusivePub = MANGA_EXCLUSIVE_PUBLISHERS.has(publisherKey(item.publisherName));
    const explicitMangaWord = /\bmanga\b/i.test(item.title);
    const aniVerified = Boolean(ctx.aniList?.matched);

    if (aniVerified || isExclusivePub || explicitMangaWord) {
      const confidence = aniVerified ? 0.93 : isExclusivePub ? 0.89 : 0.83;
      if (confidence >= opts.minConfidence) {
        const why = aniVerified
          ? "AniList ile manga olduğu doğrulandı — yeni seri ve cilt sayfası açıldı"
          : isExclusivePub
            ? `${item.publisherName} yeni manga serisi — otomatik özel sayfa açıldı`
            : "Başlıkta manga ibaresi tespit edildi — özel sayfa açıldı";
        return {
          kind: "create_series",
          seriesTitle: cleanSeries,
          aliases: [...new Set([...parsed.aliases, ...(ctx.aniList?.aliases ?? [])])].slice(0, 8),
          author: item.author,
          volumeNumber: parsed.number,
          label: parsed.label,
          editionTag: null,
          shelf: null,
          genres: ctx.aniList?.genres ?? [],
          description: null,
          confidence,
          reason: why,
        };
      }
    }
  }

  return {
    kind: "skip",
    confidence: top?.score ?? 0.45,
    reason: top
      ? `“${top.series.title}” ile kısmen benziyor (%${Math.round(top.score * 100)}), onay veya harici AI bekliyor`
      : "Katalogda eşleşme bulunamadı, doğrulama bekliyor",
  };
}

/** Harici LLM JSON yanıtını güvenli biçimde ayrıştırıp doğrular. */
export function parseLlmDecisions(
  rawText: string,
  validListingIds: Set<number>,
  validSeriesIds: Set<number>,
  validVolumeIds: Set<number>,
): Map<number, AiDecision> {
  const out = new Map<number, AiDecision>();
  const stripped = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");
  const jsonStr = start >= 0 && end > start ? stripped.slice(start, end + 1) : stripped;

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    return out;
  }

  const arr = Array.isArray(parsed)
    ? parsed
    : Array.isArray((parsed as { decisions?: unknown })?.decisions)
      ? (parsed as { decisions: unknown[] }).decisions
      : [];

  for (const row of arr) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const listingId = Number(r.listingId);
    if (!Number.isInteger(listingId) || !validListingIds.has(listingId)) continue;
    const action = String(r.action ?? "").trim();
    const confidence = Math.max(0, Math.min(1, Number(r.confidence) || 0));
    const reason = String(r.reason ?? "").trim().slice(0, 220) || "Yapay zeka kararı";

    if (action === "match_volume") {
      const volumeId = Number(r.volumeId);
      if (Number.isInteger(volumeId) && validVolumeIds.has(volumeId)) {
        out.set(listingId, { kind: "match_volume", volumeId, confidence, reason });
      }
    } else if (action === "create_volume") {
      const seriesId = Number(r.seriesId);
      const volumeNumber = Number(r.volumeNumber);
      if (
        Number.isInteger(seriesId) &&
        validSeriesIds.has(seriesId) &&
        Number.isInteger(volumeNumber) &&
        volumeNumber >= 0 &&
        volumeNumber <= 500
      ) {
        const label = typeof r.label === "string" && r.label.trim() ? r.label.trim().slice(0, 24) : null;
        const editionTag =
          typeof r.editionTag === "string" && r.editionTag.trim() ? r.editionTag.trim().slice(0, 40) : null;
        out.set(listingId, { kind: "create_volume", seriesId, volumeNumber, label, editionTag, confidence, reason });
      }
    } else if (action === "create_series") {
      const seriesTitle = typeof r.seriesTitle === "string" ? r.seriesTitle.trim().slice(0, 140) : "";
      if (seriesTitle.length < 2) continue;
      const aliases = Array.isArray(r.aliases)
        ? r.aliases
            .filter((x): x is string => typeof x === "string" && x.trim().length >= 2)
            .map((x) => x.trim().slice(0, 120))
            .slice(0, 8)
        : [];
      const volNumRaw = r.volumeNumber;
      const volumeNumber =
        volNumRaw === null || volNumRaw === undefined || volNumRaw === ""
          ? null
          : Number.isInteger(Number(volNumRaw)) && Number(volNumRaw) >= 0 && Number(volNumRaw) <= 500
            ? Number(volNumRaw)
            : null;
      const label = typeof r.label === "string" && r.label.trim() ? r.label.trim().slice(0, 24) : null;
      const editionTag =
        typeof r.editionTag === "string" && r.editionTag.trim() ? r.editionTag.trim().slice(0, 40) : null;
      const rawShelf = typeof r.shelf === "string" ? r.shelf.trim() : "";
      const shelf = VALID_SHELVES.has(rawShelf) ? rawShelf : null;
      const genres = Array.isArray(r.genres)
        ? r.genres
            .filter((x): x is string => typeof x === "string" && x.trim().length >= 2)
            .map((x) => x.trim().slice(0, 32))
            .slice(0, 4)
        : [];
      const description =
        typeof r.description === "string" && r.description.trim().length >= 15
          ? r.description.trim().slice(0, 360)
          : null;
      const author = typeof r.author === "string" && r.author.trim() ? r.author.trim().slice(0, 100) : null;
      out.set(listingId, {
        kind: "create_series",
        seriesTitle,
        aliases,
        author,
        volumeNumber,
        label,
        editionTag,
        shelf,
        genres,
        description,
        confidence,
        reason,
      });
    } else if (action === "reject") {
      out.set(listingId, { kind: "reject", confidence, reason });
    } else {
      out.set(listingId, { kind: "skip", confidence, reason });
    }
  }

  return out;
}

/** Veritabanı + ortam değişkenlerinden aktif AI ayarlarını okur. */
export async function getAiSettings(): Promise<AiSettingsData> {
  const db = await getDb();
  const [row] = await db.select().from(s.aiSettings).where(eq(s.aiSettings.id, 1));
  if (!row) {
    return {
      autoEnabled: true,
      autoCreatePages: true,
      autoRejectNonManga: true,
      provider: "auto",
      model: null,
      apiKey: null,
      apiBaseUrl: null,
      minConfidence: 0.78,
      batchLimit: 50,
      lastRunAt: null,
      lastRunSummary: null,
    };
  }
  const provider: AiProvider =
    row.provider === "builtin" || row.provider === "gemini" || row.provider === "openai" ? row.provider : "auto";
  return {
    autoEnabled: row.autoEnabled,
    autoCreatePages: row.autoCreatePages,
    autoRejectNonManga: row.autoRejectNonManga,
    provider,
    model: row.model,
    apiKey: row.apiKey,
    apiBaseUrl: row.apiBaseUrl,
    minConfidence: row.minConfidence,
    batchLimit: row.batchLimit,
    lastRunAt: row.lastRunAt,
    lastRunSummary: row.lastRunSummary,
  };
}

/** Hangi AI motorunun kullanılacağını ve varsa anahtarını belirler. */
export function resolveActiveEngine(cfg: AiSettingsData): {
  engine: AiEngineUsed;
  apiKey: string | null;
  model: string | null;
  baseUrl: string | null;
  fromEnv: boolean;
} {
  const dbKey = cfg.apiKey?.trim() || null;
  const envGemini = process.env.GEMINI_API_KEY?.trim() || null;
  const envOpenAi = process.env.OPENAI_API_KEY?.trim() || null;
  const envGeneric = process.env.AI_API_KEY?.trim() || null;
  const envProvider = process.env.AI_PROVIDER?.trim().toLowerCase() || "";
  const envModel = process.env.AI_MODEL?.trim() || null;
  const envBase = process.env.AI_BASE_URL?.trim() || null;

  if (cfg.provider === "builtin") {
    return { engine: "builtin", apiKey: null, model: null, baseUrl: null, fromEnv: false };
  }
  if (cfg.provider === "gemini") {
    const key = dbKey || envGemini || envGeneric;
    if (key) {
      return {
        engine: "gemini",
        apiKey: key,
        model: cfg.model?.trim() || envModel || "gemini-4-hydrogen",
        baseUrl: null,
        fromEnv: !dbKey,
      };
    }
    return { engine: "builtin", apiKey: null, model: null, baseUrl: null, fromEnv: false };
  }
  if (cfg.provider === "openai") {
    const key = dbKey || envOpenAi || envGeneric;
    if (key) {
      return {
        engine: "openai",
        apiKey: key,
        model: cfg.model?.trim() || envModel || "gpt-6-luna",
        baseUrl: cfg.apiBaseUrl?.trim() || envBase || "https://api.openai.com/v1",
        fromEnv: !dbKey,
      };
    }
    return { engine: "builtin", apiKey: null, model: null, baseUrl: null, fromEnv: false };
  }

  // provider === "auto"
  if (dbKey) {
    const looksOpenAi = Boolean(cfg.apiBaseUrl?.trim()) || dbKey.startsWith("sk-") || dbKey.startsWith("gsk_");
    return looksOpenAi
      ? {
          engine: "openai",
          apiKey: dbKey,
          model: cfg.model?.trim() || envModel || "gpt-6-luna",
          baseUrl: cfg.apiBaseUrl?.trim() || envBase || "https://api.openai.com/v1",
          fromEnv: false,
        }
      : {
          engine: "gemini",
          apiKey: dbKey,
          model: cfg.model?.trim() || envModel || "gemini-4-hydrogen",
          baseUrl: null,
          fromEnv: false,
        };
  }
  if (envGemini || (envGeneric && envProvider !== "openai")) {
    return {
      engine: "gemini",
      apiKey: envGemini || envGeneric,
      model: cfg.model?.trim() || envModel || "gemini-4-hydrogen",
      baseUrl: null,
      fromEnv: true,
    };
  }
  if (envOpenAi || envGeneric) {
    return {
      engine: "openai",
      apiKey: envOpenAi || envGeneric,
      model: cfg.model?.trim() || envModel || "gpt-6-luna",
      baseUrl: cfg.apiBaseUrl?.trim() || envBase || "https://api.openai.com/v1",
      fromEnv: true,
    };
  }
  return { engine: "builtin", apiKey: null, model: null, baseUrl: null, fromEnv: false };
}

/** Güvenli uç nokta kontrolü (SSRF önlemi). */
export function isSafeApiBaseUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol === "https:") return true;
    if (u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1")) return true;
    return false;
  } catch {
    return false;
  }
}

async function callExternalLlmBatch(
  engine: "gemini" | "openai",
  apiKey: string,
  model: string,
  baseUrl: string | null,
  batch: {
    listing: PendingListingInput;
    candidates: SeriesCandidate[];
  }[],
  opts: { autoCreatePages: boolean; autoRejectNonManga: boolean },
): Promise<Map<number, AiDecision>> {
  const validListingIds = new Set<number>();
  const validSeriesIds = new Set<number>();
  const validVolumeIds = new Set<number>();

  const payloadItems = batch.map(({ listing, candidates }) => {
    validListingIds.add(listing.id);
    return {
      listingId: listing.id,
      rawTitle: listing.title,
      publisher: listing.publisherName,
      author: listing.author,
      store: listing.storeName,
      priceTl: Number((listing.price / 100).toFixed(2)),
      isbn: listing.isbn,
      candidateSeries: candidates.map((c) => {
        validSeriesIds.add(c.series.id);
        return {
          seriesId: c.series.id,
          title: c.series.title,
          aliases: c.series.aliases.slice(0, 4),
          similarity: c.score,
          existingVolumes: c.volumes.slice(0, 40).map((v) => {
            validVolumeIds.add(v.id);
            return { volumeId: v.id, number: v.number, label: v.label };
          }),
        };
      }),
    };
  });

  const systemPrompt = [
    "Sen Türkiye'nin manga fiyat karşılaştırma sitesi Mangastik'in katalog eşleştirme yapay zekâsısın.",
    "Sana henüz kataloğa bağlanmamış mağaza ürünleri ve katalogdaki en yakın seri/cilt adayları verilecek.",
    "Her ürün için SADECE geçerli JSON formatında karar döndür: { \"decisions\": [ ... ] }.",
    "İzin verilen action değerleri:",
    "1) \"match_volume\": Ürün listedeki existingVolumes içindeki mevcut bir ciltle aynıysa. Alanlar: listingId, action, volumeId, confidence (0..1), reason (kısa Türkçe).",
    "2) \"create_volume\": Ürün candidateSeries içindeki mevcut bir serinin katalogda olmayan yeni bir cildiyse. Alanlar: listingId, action, seriesId, volumeNumber (0=tek cilt veya 1..500), label (ikili ciltse '1-2' yoksa null), editionTag (özel baskıysa ör. 'Şömizli' yoksa null), confidence, reason.",
    opts.autoCreatePages
      ? `3) "create_series": Ürün gerçek bir Türkçe manga (veya webtoon/manhwa) ama katalogda serisi yoksa (veya özel/şömizli/sert kapak ayrı baskıysa) yeni özel sayfa aç. Alanlar: listingId, action, seriesTitle (temiz seri adı, cilt no ve yayınevi olmadan), aliases (İngilizce/Romaji adlar dizisi), author, volumeNumber (tek ciltse 0 veya null, numaralıysa tamsayı), label, editionTag, shelf (sadece şunlardan biri: ${SHELF_ORDER.join(", ")}), genres (en fazla 3 Türkçe tür), description (1-2 cümle doğal Türkçe kısa özet), confidence, reason.`
      : "3) Yeni seri açma kapalı; yeni seri gerekiyorsa 'skip' döndür.",
    opts.autoRejectNonManga
      ? "4) \"reject\": Ürün manga değilse (roman, light novel, Batı çizgi romanı, boyama, artbook, defter, figür, kutulu çoklu set vb.). Alanlar: listingId, action, confidence, reason."
      : "4) Otomatik gizleme kapalı; manga değilse 'skip' döndür.",
    "5) \"skip\": Emin değilsen (confidence < 0.75).",
    "KURALLAR: Asla uydurma volumeId/seriesId verme; sadece sana verilen ID'leri kullan. Fiyat normal cildin 2.5 katından fazlaysa kutulu set olabilir, dikkat et.",
  ].join("\n");

  const userPrompt = JSON.stringify({ items: payloadItems });

  let rawText = "";
  if (engine === "gemini") {
    const nextGen = /^gemini-(?:4|3(?:\.\d+)?)(?:-|$)/i.test(model.trim());
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const generationConfig: Record<string, unknown> = {
      responseMimeType: "application/json",
    };
    if (nextGen) {
      generationConfig.thinkingConfig = { thinkingLevel: "LOW" };
    } else {
      generationConfig.temperature = 0.1;
    }
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig,
      }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) throw new Error(`Gemini API HTTP ${res.status}`);
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    };
    rawText = (data.candidates?.[0]?.content?.parts ?? [])
      .filter((p) => !p.thought)
      .map((p) => p.text ?? "")
      .join("\n")
      .trim();
  } else {
    const cleanBase = (baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "");
    if (!isSafeApiBaseUrl(cleanBase)) throw new Error("Geçersiz API URL");
    const isReasoning = /^(?:gpt-[56](?:\.\d+)?|o[134])(?:-|$)/i.test(model.trim());
    const res = await fetch(`${cleanBase}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        ...(isReasoning ? {} : { temperature: 0.1 }),
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) throw new Error(`OpenAI API HTTP ${res.status}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    rawText = data.choices?.[0]?.message?.content ?? "";
  }

  return parseLlmDecisions(rawText, validListingIds, validSeriesIds, validVolumeIds);
}

async function ensureUniqueSeriesSlug(baseSlug: string, pubSlug: string, usedSlugs: Set<string>): Promise<string> {
  let slug = baseSlug || "manga";
  if (usedSlugs.has(slug)) slug = `${slug}-${pubSlug}`;
  for (let n = 2; usedSlugs.has(slug); n++) slug = `${baseSlug || "manga"}-${pubSlug}-${n}`;
  usedSlugs.add(slug);
  return slug;
}

async function ensureUniqueVolumeSlug(baseSlug: string, usedVolSlugs: Set<string>): Promise<string> {
  let slug = baseSlug || "manga-cilt";
  for (let n = 2; usedVolSlugs.has(slug); n++) slug = `${baseSlug}-${n}`;
  usedVolSlugs.add(slug);
  return slug;
}

async function linkGenresToSeries(seriesId: number, genreNames: string[]) {
  if (!genreNames.length) return;
  const db = await getDb();
  const cleanNames = [...new Set(genreNames.map((g) => g.trim()).filter((g) => g.length >= 2))].slice(0, 4);
  if (!cleanNames.length) return;
  await db
    .insert(s.genres)
    .values(cleanNames.map((name) => ({ name, slug: slugify(name) || fold(name).replace(/\s+/g, "-") })))
    .onConflictDoNothing();
  const rowsG = await db.select().from(s.genres).where(inArray(s.genres.name, cleanNames));
  if (rowsG.length) {
    await db
      .insert(s.seriesGenres)
      .values(rowsG.map((g) => ({ seriesId, genreId: g.id })))
      .onConflictDoNothing();
  }
}

type RuntimeCatalog = {
  allSeries: CatalogSeriesInfo[];
  seriesById: Map<number, CatalogSeriesInfo>;
  volumesBySeries: Map<number, CatalogVolumeInfo[]>;
  volumeById: Map<number, CatalogVolumeInfo>;
  volumeByIsbn: Map<string, number>;
  avgPriceByVolume: Map<number, number>;
  pubSlugById: Map<number, string>;
  usedSeriesSlugs: Set<string>;
  usedVolumeSlugs: Set<string>;
};

async function loadRuntimeCatalog(): Promise<RuntimeCatalog> {
  const db = await getDb();
  const [seriesRows, volRows, pubRows, avgRows] = await Promise.all([
    db.select().from(s.series),
    db.select().from(s.volumes),
    db.select({ id: s.publishers.id, slug: s.publishers.slug }).from(s.publishers),
    rows<{ id: number; price: number }>(sql`
      SELECT volume_id AS id, avg(price)::float8 AS price FROM listings WHERE volume_id IS NOT NULL GROUP BY 1`),
  ]);

  const allSeries: CatalogSeriesInfo[] = seriesRows.map((x) => ({
    id: x.id,
    slug: x.slug,
    title: x.title,
    aliases: x.aliases,
    publisherId: x.publisherId,
    author: x.author,
    shelf: x.shelf,
  }));
  const seriesById = new Map(allSeries.map((x) => [x.id, x]));
  const volumesBySeries = new Map<number, CatalogVolumeInfo[]>();
  const volumeById = new Map<number, CatalogVolumeInfo>();
  const volumeByIsbn = new Map<string, number>();
  const usedVolumeSlugs = new Set<string>();

  for (const v of volRows) {
    const info: CatalogVolumeInfo = {
      id: v.id,
      seriesId: v.seriesId,
      number: v.number,
      label: v.label,
      slug: v.slug,
      isbn: v.isbn,
    };
    volumeById.set(v.id, info);
    usedVolumeSlugs.add(v.slug);
    if (v.isbn) volumeByIsbn.set(v.isbn, v.id);
    // Kutulu setler tekil cilt numarası taşımaz; cilt eşleştirmesine karışmasın.
    if (v.isSet) continue;
    const list = volumesBySeries.get(v.seriesId) ?? [];
    list.push(info);
    volumesBySeries.set(v.seriesId, list);
  }

  return {
    allSeries,
    seriesById,
    volumesBySeries,
    volumeById,
    volumeByIsbn,
    avgPriceByVolume: new Map(avgRows.map((x) => [x.id, x.price])),
    pubSlugById: new Map(pubRows.map((x) => [x.id, x.slug])),
    usedSeriesSlugs: new Set(allSeries.map((x) => x.slug)),
    usedVolumeSlugs,
  };
}

/** Tek bir AI (veya manuel 1-tık) kararını veritabanına güvenli şekilde uygular. */
/** Bu ilanla otomatik yeni seri açılması engelli mi? */
export function blocksNewSeries(item: Pick<PendingListingInput, "adapterKey">): boolean {
  return Boolean(item.adapterKey && MIXED_CATALOG_KEYS.has(item.adapterKey));
}

async function applyDecision(
  item: PendingListingInput,
  decision: AiDecision,
  engine: AiEngineUsed | "manual",
  cat: RuntimeCatalog,
): Promise<{
  outcome: "matched" | "created_volume" | "created_series" | "rejected" | "skipped";
  volumeSlug?: string;
  seriesSlug?: string;
}> {
  const db = await getDb();

  // Karışık katalog mağazaları (roman + manga) otomatik yeni seri açamaz; yalnızca yönetici açabilir.
  if (engine !== "manual" && decision.kind === "create_series" && blocksNewSeries(item)) {
    decision = {
      kind: "skip",
      confidence: decision.confidence,
      reason: `${item.storeName} karışık katalog: katalogda olmayan ürünle yeni seri açılmaz (manga olduğu başka mağazadan doğrulanmalı)`,
    };
  }

  if (decision.kind === "skip") {
    await db.insert(s.aiMatchLogs).values({
      listingId: item.id,
      action: "skipped",
      engine,
      confidence: decision.confidence,
      reason: decision.reason,
    });
    return { outcome: "skipped" };
  }

  if (decision.kind === "reject") {
    await db
      .update(s.listings)
      .set({ matchStatus: "rejected", matchScore: decision.confidence })
      .where(and(eq(s.listings.id, item.id), eq(s.listings.matchStatus, "pending")));
    await db
      .update(s.matchCandidates)
      .set({ status: "rejected", reviewedAt: new Date() })
      .where(eq(s.matchCandidates.listingId, item.id));
    await db.insert(s.aiMatchLogs).values({
      listingId: item.id,
      action: "rejected",
      engine,
      confidence: decision.confidence,
      reason: decision.reason,
    });
    return { outcome: "rejected" };
  }

  if (decision.kind === "match_volume") {
    const vol = cat.volumeById.get(decision.volumeId);
    if (!vol) return { outcome: "skipped" };
    const [updated] = await db
      .update(s.listings)
      .set({ volumeId: vol.id, matchStatus: engine === "manual" ? "approved" : "auto", matchScore: decision.confidence })
      .where(and(eq(s.listings.id, item.id), eq(s.listings.matchStatus, "pending")))
      .returning({ id: s.listings.id });
    if (!updated) return { outcome: "skipped" };
    await db
      .update(s.matchCandidates)
      .set({ status: "rejected", reviewedAt: new Date() })
      .where(eq(s.matchCandidates.listingId, item.id));
    await db
      .update(s.matchCandidates)
      .set({ status: "approved", reviewedAt: new Date() })
      .where(and(eq(s.matchCandidates.listingId, item.id), eq(s.matchCandidates.volumeId, vol.id)));
    await db
      .update(s.volumes)
      .set({
        coverUrl: sql`coalesce(${s.volumes.coverUrl}, ${item.coverUrl})`,
        releaseDate: sql`coalesce(${s.volumes.releaseDate}, ${item.releaseDate}::date)`,
      })
      .where(eq(s.volumes.id, vol.id));
    await db.insert(s.aiMatchLogs).values({
      listingId: item.id,
      volumeId: vol.id,
      seriesId: vol.seriesId,
      action: "matched",
      engine,
      confidence: decision.confidence,
      reason: decision.reason,
    });
    return { outcome: "matched", volumeSlug: vol.slug, seriesSlug: cat.seriesById.get(vol.seriesId)?.slug };
  }

  // create_volume veya create_series
  let targetSeries: CatalogSeriesInfo | undefined;
  let createdNewSeries = false;
  let volumeNumber = 0;
  let label: string | null = null;
  let genresToLink: string[] = [];

  if (decision.kind === "create_volume") {
    const baseSeries = cat.seriesById.get(decision.seriesId);
    if (!baseSeries) return { outcome: "skipped" };
    volumeNumber = decision.volumeNumber;
    label = decision.label;

    const existingVol = (cat.volumesBySeries.get(baseSeries.id) ?? []).find((v) => v.number === volumeNumber);
    if (existingVol && !decision.editionTag) {
      // Cilt zaten mevcut → doğrudan eşleştir
      return applyDecision(
        item,
        { kind: "match_volume", volumeId: existingVol.id, confidence: decision.confidence, reason: decision.reason },
        engine,
        cat,
      );
    }

    if (existingVol && decision.editionTag) {
      // (series_id, number) çakışması + özel baskı → ayrı özel baskı serisine yönlendir
      const edTitle = `${baseSeries.title} (${decision.editionTag})`;
      const edKey = seriesKey(edTitle);
      targetSeries = cat.allSeries.find((se) => se.publisherId === item.publisherId && seriesKey(se.title) === edKey);
      if (!targetSeries) {
        const pubSlug = cat.pubSlugById.get(item.publisherId) ?? "yayinevi";
        const slug = await ensureUniqueSeriesSlug(slugify(edTitle), pubSlug, cat.usedSeriesSlugs);
        const [inserted] = await db
          .insert(s.series)
          .values({
            title: edTitle,
            aliases: [...new Set([baseSeries.title, ...baseSeries.aliases])].slice(0, 10),
            author: item.author ?? baseSeries.author,
            slug,
            publisherId: item.publisherId,
            shelf: baseSeries.shelf,
          })
          .returning();
        targetSeries = {
          id: inserted.id,
          slug: inserted.slug,
          title: inserted.title,
          aliases: inserted.aliases,
          publisherId: inserted.publisherId,
          author: inserted.author,
          shelf: inserted.shelf,
        };
        cat.allSeries.push(targetSeries);
        cat.seriesById.set(targetSeries.id, targetSeries);
        createdNewSeries = true;
      }
    } else {
      targetSeries = baseSeries;
    }
  } else {
    // create_series — "Noragami 5 Başıboş Tanrı" gibi başlıklar yeni seri değil, bilinen serinin cildidir.
    if (!decision.editionTag && !decision.volumeNumber) {
      const known = resolveKnownSeries(
        cleanListingTitle(item.title, item.publisherName).cleaned,
        cat.allSeries.filter((se) => se.publisherId === item.publisherId),
      );
      const vol = known && (cat.volumesBySeries.get(known.series.id) ?? []).find((v) => v.number === (known.number ?? 0));
      const base = { confidence: Math.max(0.9, decision.confidence), reason: `“${known?.series.title}” serisinin cildi (ek açıklamalı başlık)` };
      if (vol) return applyDecision(item, { kind: "match_volume", volumeId: vol.id, ...base }, engine, cat);
      if (known?.number)
        return applyDecision(item, { kind: "create_volume", seriesId: known.series.id, volumeNumber: known.number, label: null, editionTag: null, ...base }, engine, cat);
    }
    const wantedTitle = decision.editionTag && !decision.seriesTitle.includes(decision.editionTag)
      ? `${decision.seriesTitle} (${decision.editionTag})`
      : decision.seriesTitle;
    const wantedKey = seriesKey(wantedTitle);
    volumeNumber = decision.volumeNumber ?? 0;
    label = decision.label;
    genresToLink = decision.genres;

    // Aynı batch içinde veya katalogda aynı seri zaten açıldıysa tekrar açma!
    const existingSeries = cat.allSeries.find(
      (se) =>
        se.publisherId === item.publisherId &&
        [se.title, ...se.aliases].some((n) => seriesKey(n) === wantedKey),
    );
    if (existingSeries) {
      targetSeries = existingSeries;
      const existingVol = (cat.volumesBySeries.get(existingSeries.id) ?? []).find((v) => v.number === volumeNumber);
      if (existingVol) {
        return applyDecision(
          item,
          { kind: "match_volume", volumeId: existingVol.id, confidence: decision.confidence, reason: decision.reason },
          engine,
          cat,
        );
      }
    } else {
      const pubSlug = cat.pubSlugById.get(item.publisherId) ?? "yayinevi";
      const slug = await ensureUniqueSeriesSlug(slugify(wantedTitle), pubSlug, cat.usedSeriesSlugs);
      const [inserted] = await db
        .insert(s.series)
        .values({
          title: wantedTitle,
          aliases: [...new Set(decision.aliases.filter((a) => fold(a) !== fold(wantedTitle)))].slice(0, 10),
          author: decision.author ?? item.author,
          slug,
          publisherId: item.publisherId,
          shelf: decision.shelf,
          description: decision.description,
        })
        .returning();
      targetSeries = {
        id: inserted.id,
        slug: inserted.slug,
        title: inserted.title,
        aliases: inserted.aliases,
        publisherId: inserted.publisherId,
        author: inserted.author,
        shelf: inserted.shelf,
      };
      cat.allSeries.push(targetSeries);
      cat.seriesById.set(targetSeries.id, targetSeries);
      createdNewSeries = true;
      if (genresToLink.length) await linkGenresToSeries(targetSeries.id, genresToLink);
    }
  }

  // Hedef seride cilt zaten oluştuysa eşleştir, değilse yeni cilt sayfası aç
  const existingVolAfter = (cat.volumesBySeries.get(targetSeries.id) ?? []).find((v) => v.number === volumeNumber);
  if (existingVolAfter) {
    return applyDecision(
      item,
      { kind: "match_volume", volumeId: existingVolAfter.id, confidence: decision.confidence, reason: decision.reason },
      engine,
      cat,
    );
  }

  const baseVolSlug = volumeNumber
    ? `${targetSeries.slug}-cilt-${slugify(label ?? String(volumeNumber))}`
    : `${targetSeries.slug}-tek-cilt`;
  const volSlug = await ensureUniqueVolumeSlug(baseVolSlug, cat.usedVolumeSlugs);
  const isbn = item.isbn && !cat.volumeByIsbn.has(item.isbn) ? item.isbn : null;
  const searchText = fold(
    `${targetSeries.title} ${targetSeries.aliases.join(" ")} ${label ?? (volumeNumber || "")} ${targetSeries.author ?? ""} ${item.publisherName} ${isbn ?? ""}`,
  );

  const [newVol] = await db
    .insert(s.volumes)
    .values({
      seriesId: targetSeries.id,
      number: volumeNumber,
      label,
      slug: volSlug,
      isbn,
      coverUrl: item.coverUrl,
      releaseDate: item.releaseDate,
      isPreorder: item.isPreorder,
      searchText,
    })
    .returning();

  const volInfo: CatalogVolumeInfo = {
    id: newVol.id,
    seriesId: newVol.seriesId,
    number: newVol.number,
    label: newVol.label,
    slug: newVol.slug,
    isbn: newVol.isbn,
  };
  cat.volumeById.set(volInfo.id, volInfo);
  if (volInfo.isbn) cat.volumeByIsbn.set(volInfo.isbn, volInfo.id);
  const sVols = cat.volumesBySeries.get(targetSeries.id) ?? [];
  sVols.push(volInfo);
  cat.volumesBySeries.set(targetSeries.id, sVols);

  await db
    .update(s.listings)
    .set({
      volumeId: newVol.id,
      matchStatus: engine === "manual" ? "approved" : "auto",
      matchScore: decision.confidence,
    })
    .where(eq(s.listings.id, item.id));
  await db
    .update(s.matchCandidates)
    .set({ status: "rejected", reviewedAt: new Date() })
    .where(eq(s.matchCandidates.listingId, item.id));

  const action = createdNewSeries ? "created_series" : "created_volume";
  await db.insert(s.aiMatchLogs).values({
    listingId: item.id,
    volumeId: newVol.id,
    seriesId: targetSeries.id,
    action,
    engine,
    confidence: decision.confidence,
    reason: decision.reason,
    createdNewSeries,
    createdNewVolume: true,
  });

  return { outcome: action, volumeSlug: newVol.slug, seriesSlug: targetSeries.slug };
}

const gLock = globalThis as unknown as { __mangastikAiLock?: Promise<AiRunStats> | null };

/**
 * Bekleyen eşleşmemiş tüm ürünleri yapay zeka ile otomatik eşleştirir,
 * yeni mangalar için özel /seri/... ve /manga/... sayfalarını açar,
 * manga dışı ürünleri gizler ve kapak/tür/raf zenginleştirmesini çalıştırır.
 */
export async function runAiAutoMatcher(opts: {
  trigger?: "manual" | "auto" | "ingest";
  maxItems?: number;
  forceRetrySkipped?: boolean;
  skipPostEnrich?: boolean;
} = {}): Promise<AiRunStats> {
  if (gLock.__mangastikAiLock) {
    return gLock.__mangastikAiLock;
  }

  const task = (async (): Promise<AiRunStats> => {
    const db = await getDb();
    const cfg = await getAiSettings();
    const trigger = opts.trigger ?? "manual";

    if (trigger !== "manual" && !cfg.autoEnabled) {
      return {
        processed: 0,
        matched: 0,
        createdVolumes: 0,
        createdSeries: 0,
        rejected: 0,
        skipped: 0,
        engine: "builtin",
        summary: "Otomasyon kapalı olduğu için atlandı.",
      };
    }

    // Önce standart hızlı kural tabanlı eşleştiriciyi çalıştır (yayınevi bağlama + kesin ISBN/birebir eşleşmeler)
    await matchAll();

    const resolved = resolveActiveEngine(cfg);
    const limit = Math.max(1, Math.min(300, opts.maxItems ?? cfg.batchLimit ?? 50));

    const pending = await rows<PendingListingInput>(sql`
      SELECT l.id,
             l.store_id AS "storeId",
             st.name AS "storeName",
             (st.adapter_key NOT IN ('kitapyurdu', 'dr')) AS "catalogOnly",
           st.adapter_key AS "adapterKey",
             st.adapter_key AS "adapterKey",
             l.raw_title AS title,
             l.raw_author AS author,
             l.publisher_id AS "publisherId",
             p.name AS "publisherName",
             l.isbn,
             l.cover_url AS "coverUrl",
             l.raw_release_date::text AS "releaseDate",
             l.price,
             l.is_preorder AS "isPreorder"
      FROM listings l
      JOIN stores st ON st.id = l.store_id
      JOIN publishers p ON p.id = l.publisher_id AND p.allowed = true
      WHERE l.match_status = 'pending'
        AND l.volume_id IS NULL
        ${
          opts.forceRetrySkipped
            ? sql``
            : sql`AND NOT EXISTS (
                SELECT 1 FROM ai_match_logs a
                WHERE a.listing_id = l.id
                  AND a.action = 'skipped'
                  AND a.undone_at IS NULL
                  AND a.created_at > now() - interval '24 hours'
              )`
        }
      ORDER BY l.in_stock DESC, l.id ASC
      LIMIT ${limit}`);

    if (!pending.length) {
      const summary = "Bekleyen eşleşmemiş ürün yok — tüm katalog güncel.";
      await db
        .insert(s.aiSettings)
        .values({ id: 1, lastRunAt: new Date(), lastRunSummary: summary, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: s.aiSettings.id,
          set: { lastRunAt: new Date(), lastRunSummary: summary, updatedAt: new Date() },
        });
      return {
        processed: 0,
        matched: 0,
        createdVolumes: 0,
        createdSeries: 0,
        rejected: 0,
        skipped: 0,
        engine: resolved.engine,
        summary,
      };
    }

    const cat = await loadRuntimeCatalog();
    const stats: AiRunStats = {
      processed: 0,
      matched: 0,
      createdVolumes: 0,
      createdSeries: 0,
      rejected: 0,
      skipped: 0,
      engine: resolved.engine,
      summary: "",
    };

    const usedExternal = resolved.engine !== "builtin" && Boolean(resolved.apiKey);
    const BATCH_SIZE = 12;

    if (usedExternal && resolved.apiKey) {
      for (let i = 0; i < pending.length; i += BATCH_SIZE) {
        const slice = pending.slice(i, i + BATCH_SIZE);
        const batchInput = slice.map((item) => {
          const { cleaned } = cleanListingTitle(item.title, item.publisherName);
          const parsed = parseTitle(cleaned);
          const candidates = rankSeriesCandidates(
            cleaned,
            parsed.series,
            parsed.aliases,
            item.publisherId,
            item.author,
            cat.allSeries,
            cat.volumesBySeries,
          );
          return { listing: item, candidates };
        });

        let llmDecisions = new Map<number, AiDecision>();
        let engineForSlice: AiEngineUsed = resolved.engine;
        try {
          llmDecisions = await callExternalLlmBatch(
            resolved.engine as "gemini" | "openai",
            resolved.apiKey,
            resolved.model || (resolved.engine === "gemini" ? "gemini-4-hydrogen" : "gpt-6-luna"),
            resolved.baseUrl,
            batchInput,
            { autoCreatePages: cfg.autoCreatePages, autoRejectNonManga: cfg.autoRejectNonManga },
          );
        } catch (err) {
          console.error("Harici AI motoru başarısız, yerleşik AI kullanılıyor:", err instanceof Error ? err.message : err);
          engineForSlice = "builtin";
        }

        for (const item of slice) {
          let dec = llmDecisions.get(item.id);
          let eng: AiEngineUsed = engineForSlice;
          if (!dec || (dec.kind !== "skip" && dec.confidence < cfg.minConfidence)) {
            dec = decideBuiltIn(item, cat, {
              autoCreatePages: cfg.autoCreatePages,
              autoRejectNonManga: cfg.autoRejectNonManga,
              minConfidence: cfg.minConfidence,
            });
            eng = "builtin";
          }
          const res = await applyDecision(item, dec, eng, cat);
          stats.processed++;
          if (res.outcome === "matched") stats.matched++;
          else if (res.outcome === "created_volume") stats.createdVolumes++;
          else if (res.outcome === "created_series") stats.createdSeries++;
          else if (res.outcome === "rejected") stats.rejected++;
          else stats.skipped++;
        }
      }
    } else {
      // Yerleşik Akıllı AI (+ karma yayınevleri için AniList doğrulaması)
      let aniBudget = 12;
      for (const item of pending) {
        let ani: AniListVerification | null = null;
        const { cleaned } = cleanListingTitle(item.title, item.publisherName);
        const parsed = parseTitle(cleaned);
        const isExclusive = MANGA_EXCLUSIVE_PUBLISHERS.has(publisherKey(item.publisherName));
        const nonManga = detectNonManga(item.title, item.publisherName);
        if (!nonManga && cfg.autoCreatePages && !isExclusive && aniBudget > 0) {
          const cands = rankSeriesCandidates(
            cleaned,
            parsed.series,
            parsed.aliases,
            item.publisherId,
            item.author,
            cat.allSeries,
            cat.volumesBySeries,
          );
          if (!cands.length || cands[0].score < 0.84) {
            aniBudget--;
            ani = await verifyMangaOnAniList(parsed.series);
          }
        }

        const dec = decideBuiltIn(
          item,
          { ...cat, aniList: ani },
          {
            autoCreatePages: cfg.autoCreatePages,
            autoRejectNonManga: cfg.autoRejectNonManga,
            minConfidence: cfg.minConfidence,
          },
        );
        const res = await applyDecision(item, dec, "builtin", cat);
        stats.processed++;
        if (res.outcome === "matched") stats.matched++;
        else if (res.outcome === "created_volume") stats.createdVolumes++;
        else if (res.outcome === "created_series") stats.createdSeries++;
        else if (res.outcome === "rejected") stats.rejected++;
        else stats.skipped++;
      }
    }

    // Yeni sayfa açıldıysa tür, raf, AniList metadata ve kapakları otomatik zenginleştir
    const openedPages = stats.createdSeries + stats.createdVolumes;
    if (openedPages > 0 && !opts.skipPostEnrich) {
      try {
        await removeEmpty();
        await applyGenres();
        await syncCatalogMetadata(Math.min(15, stats.createdSeries + 3));
        await applyShelves();
        await downloadCovers(Math.min(30, openedPages + 5));
        await fillTones();
      } catch (e) {
        console.error("AI sonrası katalog zenginleştirme uyarısı:", e instanceof Error ? e.message : e);
      }
    }

    const parts: string[] = [];
    if (stats.matched) parts.push(`${stats.matched} eşleştirildi`);
    if (stats.createdSeries) parts.push(`${stats.createdSeries} yeni seri sayfası açıldı`);
    if (stats.createdVolumes) parts.push(`${stats.createdVolumes} yeni cilt sayfası açıldı`);
    if (stats.rejected) parts.push(`${stats.rejected} manga dışı gizlendi`);
    if (stats.skipped) parts.push(`${stats.skipped} onayda kaldı`);
    stats.summary = `${stats.processed} ürün incelendi: ${parts.join(", ") || "değişiklik yok"}.`;

    await db
      .insert(s.aiSettings)
      .values({ id: 1, lastRunAt: new Date(), lastRunSummary: stats.summary, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: s.aiSettings.id,
        set: { lastRunAt: new Date(), lastRunSummary: stats.summary, updatedAt: new Date() },
      });

    return stats;
  })();

  gLock.__mangastikAiLock = task;
  try {
    return await task;
  } finally {
    gLock.__mangastikAiLock = null;
  }
}

/** Tek bir eşleşmemiş ürün için 1 tıkla özel seri/cilt sayfası açar. */
export async function createDedicatedPageForListing(listingId: number): Promise<{
  ok?: string;
  error?: string;
  volumeSlug?: string;
  seriesSlug?: string;
}> {
  const [item] = await rows<PendingListingInput>(sql`
    SELECT l.id,
           l.store_id AS "storeId",
           st.name AS "storeName",
           (st.adapter_key NOT IN ('kitapyurdu', 'dr')) AS "catalogOnly",
           st.adapter_key AS "adapterKey",
           l.raw_title AS title,
           l.raw_author AS author,
           l.publisher_id AS "publisherId",
           p.name AS "publisherName",
           l.isbn,
           l.cover_url AS "coverUrl",
           l.raw_release_date::text AS "releaseDate",
           l.price,
           l.is_preorder AS "isPreorder"
    FROM listings l
    JOIN stores st ON st.id = l.store_id
    JOIN publishers p ON p.id = l.publisher_id
    WHERE l.id = ${listingId} AND l.match_status = 'pending' AND l.volume_id IS NULL`);

  if (!item) return { error: "Bu ürün bulunamadı veya daha önce işlenmiş." };

  const cat = await loadRuntimeCatalog();
  const { cleaned, editionTag } = cleanListingTitle(item.title, item.publisherName);
  const parsed = parseTitle(cleaned);
  const cleanSeries = parsed.series.trim();
  if (fold(cleanSeries).length < 2) {
    return { error: "Başlıktan geçerli seri adı çıkarılamadı." };
  }

  const ani = await verifyMangaOnAniList(cleanSeries);
  const cands = rankSeriesCandidates(
    cleaned,
    cleanSeries,
    parsed.aliases,
    item.publisherId,
    item.author,
    cat.allSeries,
    cat.volumesBySeries,
  );
  const top = cands[0];

  let dec: AiDecision;
  if (!editionTag && top && top.score >= 0.9 && parsed.number !== null) {
    dec = {
      kind: "create_volume",
      seriesId: top.series.id,
      volumeNumber: parsed.number,
      label: parsed.label,
      editionTag: null,
      confidence: 1,
      reason: `Yönetici onayıyla “${top.series.title}” serisinde yeni cilt sayfası açıldı`,
    };
  } else {
    dec = {
      kind: "create_series",
      seriesTitle: cleanSeries,
      aliases: [...new Set([...parsed.aliases, ...ani.aliases])].slice(0, 8),
      author: item.author,
      volumeNumber: parsed.number,
      label: parsed.label,
      editionTag,
      shelf: null,
      genres: ani.genres,
      description: null,
      confidence: 1,
      reason: "Yönetici tek tıkla özel seri ve cilt sayfası açtı",
    };
  }

  const res = await applyDecision(item, dec, "manual", cat);
  if (res.outcome === "created_series" || res.outcome === "created_volume") {
    try {
      await applyGenres();
      await applyShelves();
      await downloadCovers(5);
      await fillTones();
    } catch {
      /* zenginleştirme hatası sayfa açmayı engellemez */
    }
    return {
      ok: res.volumeSlug ? `Özel sayfa açıldı (/manga/${res.volumeSlug})` : "Özel sayfa açıldı.",
      volumeSlug: res.volumeSlug,
      seriesSlug: res.seriesSlug,
    };
  }
  if (res.outcome === "matched") {
    return {
      ok: res.volumeSlug ? `Mevcut sayfaya bağlandı (/manga/${res.volumeSlug})` : "Mevcut cilde bağlandı.",
      volumeSlug: res.volumeSlug,
      seriesSlug: res.seriesSlug,
    };
  }
  return { error: "Sayfa açılamadı." };
}

/** AI'ın yaptığı bir işlemi tek tıkla güvenli şekilde geri alır. */
export async function undoAiMatchLog(logId: number): Promise<{ ok?: string; error?: string }> {
  const db = await getDb();
  const [log] = await db.select().from(s.aiMatchLogs).where(eq(s.aiMatchLogs.id, logId));
  if (!log) return { error: "Kayıt bulunamadı." };
  if (log.undoneAt) return { error: "Bu işlem zaten geri alınmış." };
  if (log.action === "skipped") return { error: "Atlanan kayıt geri alınamaz." };

  await db.transaction(async (tx) => {
    await tx
      .update(s.listings)
      .set({ volumeId: null, matchStatus: "pending", matchScore: null })
      .where(eq(s.listings.id, log.listingId));
    await tx
      .update(s.matchCandidates)
      .set({ status: "pending", reviewedAt: null, reviewedBy: null })
      .where(eq(s.matchCandidates.listingId, log.listingId));
    await tx.update(s.aiMatchLogs).set({ undoneAt: new Date() }).where(eq(s.aiMatchLogs.id, logId));

    // AI'ın açtığı yeni cilt/seri başka hiçbir ilanda veya kullanıcıda kullanılmıyorsa temizle
    if (log.createdNewVolume && log.volumeId) {
      await tx.execute(sql`
        DELETE FROM volumes v
        WHERE v.id = ${log.volumeId}
          AND NOT EXISTS (SELECT 1 FROM listings l WHERE l.volume_id = v.id)
          AND NOT EXISTS (SELECT 1 FROM collection_items c WHERE c.volume_id = v.id)
          AND NOT EXISTS (SELECT 1 FROM wishlist_items w WHERE w.volume_id = v.id)
          AND NOT EXISTS (SELECT 1 FROM price_alerts a WHERE a.volume_id = v.id)`);
    }
    if (log.createdNewSeries && log.seriesId) {
      await tx.execute(sql`
        DELETE FROM series se
        WHERE se.id = ${log.seriesId}
          AND NOT EXISTS (SELECT 1 FROM volumes v WHERE v.series_id = se.id)
          AND NOT EXISTS (SELECT 1 FROM favorites f WHERE f.series_id = se.id)
          AND NOT EXISTS (SELECT 1 FROM book_notes bn WHERE bn.series_id = se.id)`);
    }
  });

  return { ok: "İşlem geri alındı; ürün tekrar bekleyen listesine döndü." };
}

/**
 * Karışık katalog mağazalarının (MIXED_CATALOG_KEYS) ürünleriyle yapay zekânın otomatik açtığı serileri
 * geri alır. O serilere sonradan bağlanan otomatik eşleşmeler de geri alınır; yönetici (manual) işlemlerine
 * ve kullanıcı verisi (kitaplık, favori, alarm) olan kayıtlara dokunulmaz. İdempotenttir: engelleme
 * kuralından sonra yeni kayıt oluşmadığı için sonraki çalışmalarda hiçbir şey yapmaz.
 */
export async function undoMixedCatalogSeries(): Promise<{ series: number; undone: number }> {
  const keys = [...MIXED_CATALOG_KEYS];
  if (!keys.length) return { series: 0, undone: 0 };
  const keyList = sql.join(keys.map((k) => sql`${k}`), sql`, `);
  const created = await rows<{ seriesId: number }>(sql`
    SELECT DISTINCT a.series_id AS "seriesId"
    FROM ai_match_logs a
    JOIN listings l ON l.id = a.listing_id
    JOIN stores st ON st.id = l.store_id
    WHERE a.action = 'created_series' AND a.created_new_series AND a.undone_at IS NULL
      AND a.engine <> 'manual' AND a.series_id IS NOT NULL AND st.adapter_key IN (${keyList})`);
  if (!created.length) return { series: 0, undone: 0 };
  const idList = sql.join(created.map((c) => sql`${c.seriesId}`), sql`, `);

  // En son işlemden başlayarak geri al: önce sonradan bağlananlar, en son seriyi açan işlem.
  const logs = await rows<{ id: number }>(sql`
    SELECT a.id FROM ai_match_logs a
    WHERE a.undone_at IS NULL AND a.engine <> 'manual'
      AND a.action IN ('matched', 'created_volume', 'created_series')
      AND (a.series_id IN (${idList}) OR a.volume_id IN (SELECT v.id FROM volumes v WHERE v.series_id IN (${idList})))
    ORDER BY a.id DESC`);
  let undone = 0;
  for (const l of logs) if ((await undoAiMatchLog(l.id)).ok) undone++;

  // Kural tabanlı eşleştiricinin bu serilere bağladığı karışık mağaza ilanlarını da çöz.
  await (await getDb()).execute(sql`
    UPDATE listings l SET volume_id = NULL, match_status = 'pending', match_score = NULL
    FROM stores st
    WHERE st.id = l.store_id AND st.adapter_key IN (${keyList})
      AND l.match_status IN ('auto', 'pending')
      AND l.volume_id IN (SELECT v.id FROM volumes v WHERE v.series_id IN (${idList}))`);
  await removeEmpty();
  return { series: created.length, undone };
}

/** Bekleyen eşleşmemiş ürün sayısını döndürür (zamanlayıcı için hızlı sorgu). */
export async function countPendingAiListings(): Promise<number> {
  const [row] = await rows<{ n: number }>(sql`
    SELECT count(*)::int AS n
    FROM listings l
    JOIN publishers p ON p.id = l.publisher_id AND p.allowed = true
    WHERE l.match_status = 'pending'
      AND l.volume_id IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM ai_match_logs a
        WHERE a.listing_id = l.id
          AND a.action = 'skipped'
          AND a.undone_at IS NULL
          AND a.created_at > now() - interval '24 hours'
      )`);
  return row?.n ?? 0;
}

/** Son AI işlem günlüklerini döndürür. */
export async function recentAiLogs(limit = 50) {
  return rows<{
    id: number;
    listingId: number;
    listingTitle: string;
    listingUrl: string;
    storeName: string;
    price: number;
    action: string;
    engine: string;
    confidence: number;
    reason: string;
    volumeSlug: string | null;
    volumeTitle: string | null;
    volumeNumber: number | null;
    volumeLabel: string | null;
    seriesSlug: string | null;
    seriesTitle: string | null;
    undoneAt: string | null;
    createdAt: string;
  }>(sql`
    SELECT a.id,
           a.listing_id AS "listingId",
           l.raw_title AS "listingTitle",
           l.url AS "listingUrl",
           st.name AS "storeName",
           l.price,
           a.action,
           a.engine,
           a.confidence,
           a.reason,
           v.slug AS "volumeSlug",
           vs.title AS "volumeTitle",
           v.number AS "volumeNumber",
           v.label AS "volumeLabel",
           se.slug AS "seriesSlug",
           se.title AS "seriesTitle",
           to_char(a.undone_at AT TIME ZONE 'Europe/Istanbul', 'DD.MM HH24:MI') AS "undoneAt",
           to_char(a.created_at AT TIME ZONE 'Europe/Istanbul', 'DD.MM HH24:MI') AS "createdAt"
    FROM ai_match_logs a
    JOIN listings l ON l.id = a.listing_id
    JOIN stores st ON st.id = l.store_id
    LEFT JOIN volumes v ON v.id = a.volume_id
    LEFT JOIN series vs ON vs.id = v.series_id
    LEFT JOIN series se ON se.id = coalesce(a.series_id, v.series_id)
    WHERE a.action <> 'skipped'
    ORDER BY a.id DESC
    LIMIT ${Math.max(1, Math.min(100, limit))}`);
}

export function maskApiKey(key: string | null | undefined): string | null {
  const k = key?.trim();
  if (!k) return null;
  if (k.length <= 8) return "••••••••";
  return `${k.slice(0, 4)}••••${k.slice(-4)}`;
}

// Keep unused export check clean for Drizzle desc import if needed later
void desc;
