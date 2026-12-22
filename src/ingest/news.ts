import * as cheerio from "cheerio";
import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import * as s from "@/db/schema";
import { fold, slugify } from "@/lib/text";
import { USER_AGENT } from "./http";

export type FeedDef = {
  source: string;
  url: string;
  language: "tr";
  /** gnews: Google Haberler arama beslemesi (başlıkta " - Yayıncı" eki, yayıncı <source> içinde, görsel yok) */
  kind?: "rss" | "wp" | "gnews";
  /** true: tüm öğeler zaten manga/anime odaklı, false: başlık/özet/etiket manga filtresinden geçer */
  mangaDedicated: boolean;
  /** Kaynaktan tek seferde alınacak maksimum öğe */
  limit?: number;
  /** true: yalnızca anime/manga fuarı, festival ve cosplay haberlerini almak için açılan tarama sorgusu */
  fairOnly?: boolean;
};

/** Yalnızca canlı sunucuda HTTP 200 ile doğrulanan aktif Türkçe manga/anime haber kaynakları. */
export const NEWS_FEEDS: FeedDef[] = [
  // WordPress REST API kaynakları (tam içerik + yüksek çözünürlüklü görsel + bol haber)
  { source: "FRPNET", url: "https://frpnet.net/wp-json/wp/v2/posts?search=manga&per_page=25&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, limit: 25 },
  { source: "FRPNET", url: "https://frpnet.net/wp-json/wp/v2/posts?search=anime&per_page=25&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, limit: 25 },
  { source: "Geekyapar!", url: "https://geekyapar.com/wp-json/wp/v2/posts?search=manga&per_page=25&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, limit: 25 },
  { source: "Geekyapar!", url: "https://geekyapar.com/wp-json/wp/v2/posts?search=anime&per_page=25&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, limit: 25 },
  { source: "Genzo Manga", url: "https://www.thegenzo.com/wp-json/wp/v2/posts?per_page=30&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, limit: 30 },
  { source: "AnimeFantastica", url: "https://www.animefantastica.com/wp-json/wp/v2/posts?per_page=25&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: true, limit: 25 },
  { source: "Atarita", url: "https://www.atarita.com/wp-json/wp/v2/posts?search=manga&per_page=15&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, limit: 15 },
  { source: "Atarita", url: "https://www.atarita.com/wp-json/wp/v2/posts?search=anime&per_page=15&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, limit: 15 },
  { source: "SaveButonu", url: "https://savebutonu.com/wp-json/wp/v2/posts?search=manga&per_page=15&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, limit: 15 },
  { source: "SaveButonu", url: "https://savebutonu.com/wp-json/wp/v2/posts?search=anime&per_page=15&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, limit: 15 },

  // Doğrulanmış Türkçe RSS beslemeleri (Kayıp Rıhtım çoklu sayfa arşivi dahil)
  { source: "Kayıp Rıhtım", url: "https://kayiprihtim.com/category/haberler/cizgi-roman-manga/feed/", language: "tr", kind: "rss", mangaDedicated: false, limit: 15 },
  { source: "Kayıp Rıhtım", url: "https://kayiprihtim.com/category/haberler/cizgi-roman-manga/feed/?paged=2", language: "tr", kind: "rss", mangaDedicated: false, limit: 15 },
  { source: "Kayıp Rıhtım", url: "https://kayiprihtim.com/category/haberler/cizgi-roman-manga/feed/?paged=3", language: "tr", kind: "rss", mangaDedicated: false, limit: 15 },
  { source: "Kayıp Rıhtım", url: "https://kayiprihtim.com/feed/", language: "tr", kind: "rss", mangaDedicated: false, limit: 15 },
  { source: "IGN Türkiye", url: "https://tr.ign.com/feed.xml", language: "tr", kind: "rss", mangaDedicated: false, limit: 40 },
  { source: "Webtekno", url: "https://www.webtekno.com/rss.xml", language: "tr", kind: "rss", mangaDedicated: false, limit: 40 },
  { source: "DonanımHaber", url: "https://www.donanimhaber.com/rss/tum/", language: "tr", kind: "rss", mangaDedicated: false, limit: 40 },
  { source: "Beyazperde", url: "https://www.beyazperde.com/rss/haberler.xml", language: "tr", kind: "rss", mangaDedicated: false, limit: 25 },
  { source: "Playtuşu", url: "https://www.playtusu.com/feed/", language: "tr", kind: "rss", mangaDedicated: false, limit: 15 },
  { source: "Bigumigu", url: "https://bigumigu.com/feed/", language: "tr", kind: "rss", mangaDedicated: false, limit: 15 },

  // Anime fuarı / festival / cosplay odaklı tarama sorguları: yalnızca isFairNews'ten geçen haberler alınır
  { source: "FRPNET", url: "https://frpnet.net/wp-json/wp/v2/posts?search=fuar&per_page=20&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, fairOnly: true, limit: 20 },
  { source: "FRPNET", url: "https://frpnet.net/wp-json/wp/v2/posts?search=festival&per_page=20&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, fairOnly: true, limit: 20 },
  { source: "FRPNET", url: "https://frpnet.net/wp-json/wp/v2/posts?search=cosplay&per_page=20&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, fairOnly: true, limit: 20 },
  { source: "FRPNET", url: "https://frpnet.net/wp-json/wp/v2/posts?search=cosplay%20festival&per_page=20&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, fairOnly: true, limit: 20 },
  { source: "FRPNET", url: "https://frpnet.net/wp-json/wp/v2/posts?search=comikon&per_page=15&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, fairOnly: true, limit: 15 },
  { source: "AnimeFantastica", url: "https://www.animefantastica.com/wp-json/wp/v2/posts?search=festival&per_page=15&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, fairOnly: true, limit: 15 },
  { source: "AnimeFantastica", url: "https://www.animefantastica.com/wp-json/wp/v2/posts?search=comikon&per_page=15&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, fairOnly: true, limit: 15 },
  { source: "Geekyapar!", url: "https://geekyapar.com/wp-json/wp/v2/posts?search=fuar&per_page=20&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, fairOnly: true, limit: 20 },
  { source: "Geekyapar!", url: "https://geekyapar.com/wp-json/wp/v2/posts?search=cosplay&per_page=20&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, fairOnly: true, limit: 20 },
  { source: "Atarita", url: "https://www.atarita.com/wp-json/wp/v2/posts?search=cosplay&per_page=15&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, fairOnly: true, limit: 15 },
  { source: "SaveButonu", url: "https://savebutonu.com/wp-json/wp/v2/posts?search=festival&per_page=15&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, fairOnly: true, limit: 15 },
  { source: "Medyascope", url: "https://www.medyascope.tv/wp-json/wp/v2/posts?search=anime%20festival&per_page=15&_embed=wp:featuredmedia", language: "tr", kind: "wp", mangaDedicated: false, fairOnly: true, limit: 15 },
  { source: "Kayıp Rıhtım", url: "https://kayiprihtim.com/?s=fuar&feed=rss2", language: "tr", kind: "rss", mangaDedicated: false, fairOnly: true, limit: 20 },
  { source: "Kayıp Rıhtım", url: "https://kayiprihtim.com/?s=cosplay&feed=rss2", language: "tr", kind: "rss", mangaDedicated: false, fairOnly: true, limit: 20 },

  // Google Haberler arama beslemeleri: ulusal/yerel basındaki fuar ve festival haberleri (kaynak adı yayıncıdan alınır)
  ...[
    "anime (fuarı OR festivali OR fest OR cosplay)",
    "\"manga fuarı\" OR \"manga festivali\" OR \"mangaka imza\"",
    "\"japon kültür festivali\" OR \"japonya festivali\"",
    "cosplay (yarışması OR festivali OR fuarı)",
    "comikon OR \"comic con istanbul\" OR animecon",
  ].map((q): FeedDef => ({
    source: "Google Haberler",
    url: `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=tr&gl=TR&ceid=TR:tr`,
    language: "tr",
    kind: "gnews",
    mangaDedicated: false,
    fairOnly: true,
    limit: 30,
  })),
];

/** Kesin manga/anime konu filtresi: genel oyun/Marvel/TCG gürültüsünü dışarıda bırakır. */
const MANGA_NEWS_RE =
  /\b(manga|mangaka|anime|animesi|animeleri|animenin|shonen|seinen|shoujo|josei|manhwa|manhua|webtoon|one piece|berserk|jujutsu kaisen|chainsaw man|testere adam|naruto|boruto|bleach|demon slayer|kimetsu no yaiba|iblis keser|vinland saga|attack on titan|titana saldiri|hunter x hunter|sakamoto days|sakamoto gunleri|dandadan|blue lock|dragon ball|frieren|solo leveling|spy x family|one punch man|tek yumruk|death note|olum defteri|fullmetal alchemist|celik simyaci|my hero academia|kahramanlik akademim|tokyo ghoul|tokyo gul|tokyo revengers|oshi no ko|osi no ko|kaiju no 8|gachiakuta|kagurabachi|hell s paradise|jigokuraku|sifaci gunceleri|apothecary diaries|vagabond|slam dunk|haikyuu|evangelion|cowboy bebop|junji ito|uzumaki|gerekli seyler|athica|marmara cizgi|komikseyler|akil celen|akilcelen|kurukafa|kayip kita|crunchyroll|shueisha|kodansha|shonen jump|wit studio|mappa|ufotable|toei animation|studio ghibli|miyazaki)\b/;

/** İlgisiz oyun/TCG/süper kahraman yazılarının yanlışlıkla sızmasını önleyen negatif filtre. */
const NOISE_RE = /\b(tcg turnuva|fighting souls|arc raiders|gta 6|call of duty|counter strike|valorant|league of legends)\b/;

/* ---------- Anime fuarı / festival / cosplay haberi sınıflandırıcı ---------- */

/** Kendi başına anime/manga hayran etkinliği olan fuar ve festival adları. */
const FAIR_NAMED_RE =
  /\b(animecon|anime con|anime expo|anime japan|animejapan|japan expo|jump festa|jump fiesta|otakon|anime matsuri|anime festivali|anime fuari|manga festivali|manga fuari|japonya festivali|japon festivali|japon kultur festivali|japan weekend|comiket|comic market|comikon|konoha ?fest\w*|anime fest\w*|manga fest\w*|kosplay|cosplay\w*|crunchyroll anime awards)\b/;

/** Genel etkinlik terimleri: tek başına yetmez, anime/manga/cosplay bağlamı da aranır. */
const FAIR_EVENT_RE =
  /\b(fuar\w*|festival\w*|comic con\w*|comiccon|metucon|hucon|emucon|odtucon|konvansiyon\w*|hayran bulusma\w*|imza gunu\w*|imza gunleri\w*|imza etkinlig\w*|matsuri|expo)\b/;

/** Etkinliğin anime/manga hayranlarına yönelik olduğunu gösteren bağlam. */
const FAIR_CONTEXT_RE =
  /\b(anime\w*|manga\w*|mangaka\w*|manhwa|webtoon|otaku|cosplay\w*|kosplay\w*|cosplayer\w*|japon\w*|japan|tokyo|cizgi roman\w*|comics?|seiyuu|seslendirme sanatci\w*|vtuber|crunchyroll|shonen jump)\b/;

/** Fuar haberi gibi görünen ama hayran buluşması olmayan film/müzik festivalleri ve kitlesel oyun etkinlikleri. */
const FAIR_NOISE_RE =
  /\b(film festival\w*|sinema festival\w*|muzik festival\w*|cannes|venedik|berlinale|sundance|toronto film|altin portakal|altin koza|oscar\w*|fortnite|battle pass|sezon gecisi|steam festival\w*|steam next fest|next fest|summer game fest|oyun ici etkinlig\w*|black friday|kasim indirim\w*)\b/;

/** Türk rock grubu "Manga" haberleri (konser, sahne, grup üyeleri). */
const MUSIC_BAND_RE =
  /\b(konser\w*|sahne al\w*|sahnede|rock|grubu|grup|sagopa|tarkan|lvbel|ferman akgul|kiraz festival\w*|kahve festival\w*|genclik festival\w*|istanbul festivali)\b/;

/**
 * Anime / manga fuarı, festival, cosplay yarışması ve hayran buluşması haberlerini tanır.
 * Başlıkta etkinlik terimi aranır; genel terimlerde (fuar, festival, Comic Con…) anime/manga/cosplay bağlamı da şarttır.
 */
export function isFairNews(title: string, summary: string | null, categories: string[] = []): boolean {
  const titleF = fold(title);
  const hay = fold(`${title} ${summary ?? ""} ${categories.join(" ")}`);
  if (NOISE_RE.test(hay) || FAIR_NOISE_RE.test(titleF)) return false;
  // "Manga" rock grubunun festival konserleri: anime/cosplay/Japon bağlamı yoksa ele
  if (MUSIC_BAND_RE.test(titleF) && !/\b(anime\w*|cosplay\w*|kosplay\w*|japon\w*|otaku|mangaka\w*)\b/.test(titleF)) return false;
  if (FAIR_NAMED_RE.test(titleF)) return true;
  if (!FAIR_EVENT_RE.test(titleF)) return false;
  // Başlıkta etkinlik + başlıkta bağlam → kesin; başlıkta yalnızca etkinlik → gövdede en az 2 farklı bağlam ya da cosplay
  if (FAIR_CONTEXT_RE.test(titleF)) return true;
  const ctx = new Set(hay.match(new RegExp(FAIR_CONTEXT_RE.source, "g")) ?? []);
  if ([...ctx].some((c) => /^(cosplay|kosplay)/.test(c))) return true;
  return ctx.size >= 2;
}

/** Haberin konusu: anime fuarı / etkinlik haberi ise "fuar", değilse null. */
export const newsTopic = (title: string, summary: string | null, categories: string[] = []): "fuar" | null =>
  isFairNews(title, summary, categories) ? "fuar" : null;

/** Türkçe / İngilizce / Japonca eşdeğer seri adları (haber → katalog serisi eşleştirmesi için). */
const ALIAS_GROUPS: string[][] = [
  ["one piece", "eiichiro oda", "luffy"],
  ["titana saldiri", "attack on titan", "shingeki no kyojin", "hajime isayama"],
  ["iblis keser", "demon slayer", "kimetsu no yaiba", "koyoharu gotouge"],
  ["testere adam", "chainsaw man", "tatsuki fujimoto"],
  ["celik simyaci", "fullmetal alchemist", "hiromu arakawa"],
  ["tek yumruk", "one punch man", "onepunch man"],
  ["olum defteri", "death note", "tsugumi ohba"],
  ["kahramanlik akademim", "my hero academia", "boku no hero academia", "kohei horikoshi"],
  ["tokyo gul", "tokyo ghoul", "sui ishida"],
  ["sifaci gunceleri", "apothecary diaries", "kusuriya no hitorigoto", "maomao"],
  ["osi no ko", "oshi no ko"],
  ["vadedilmis yokyer", "promised neverland", "yakusoku no neverland"],
  ["yedi olumcul gunah", "seven deadly sins", "nanatsu no taizai"],
  ["bocci the rock", "bocchi the rock"],
  ["kiyamet melegi", "seraph of the end", "owari no seraph"],
  ["cehennemdeki cennet", "hell s paradise", "hells paradise", "jigokuraku", "yuji kaku"],
  ["ask savastir", "kaguya sama", "kaguya-sama"],
  ["sokak kopekleri", "bungo stray dogs", "bungou stray dogs"],
  ["sakamoto gunleri", "sakamoto days", "yuto suzuki"],
  ["jujutsu kaisen", "lanet savaslari", "gege akutami"],
  ["berserk", "kentaro miura"],
  ["naruto", "masashi kishimoto"],
  ["bleach", "tite kubo"],
  ["dragon ball", "akira toriyama"],
  ["hunter x hunter", "yoshihiro togashi"],
  ["vinland saga", "makoto yukimura"],
  ["spy x family", "tatsuya endo"],
  ["dandadan", "yukinobu tatsu"],
  ["frieren", "sousou no frieren"],
  ["solo leveling"],
  ["blue lock"],
  ["tokyo revengers", "tokyo intikamcilari"],
  ["mob psycho 100", "mob psycho"],
  ["dr stone", "dr. stone"],
  ["black clover", "kara yonca"],
  ["fairy tail"],
  ["haikyuu", "haikyu"],
  ["slam dunk", "takehiko inoue"],
  ["vagabond"],
  ["monster", "naoki urasawa"],
  ["uzumaki", "tomie", "junji ito"],
  ["kaiju no 8", "kaiju 8"],
  ["gachiakuta"],
  ["wind breaker"],
  ["blue period"],
  ["zom 100"],
  ["mashle"],
  ["re zero", "re:zero"],
  ["mushoku tensei"],
  ["sword art online"],
  ["neon genesis evangelion", "evangelion"],
  ["cowboy bebop"],
  ["nana"],
  ["horimiya"],
  ["another"],
  ["gantz"],
  ["hellsing"],
  ["claymore"],
  ["akame keser", "akame ga kill"],
  ["gintama"],
  ["jojo", "jojo s bizarre adventure"],
];

export type CatalogSeriesEntry = {
  id: number;
  title: string;
  aliases: string[];
  author?: string | null;
};

export type ParsedNews = {
  title: string;
  summary: string | null;
  highlight: string | null;
  url: string;
  source: string;
  language: "tr";
  imageUrl: string | null;
  publishedAt: Date;
  categories: string[];
  topic: "fuar" | null;
};

const stripHtml = (raw: string) =>
  cheerio
    .load(`<div>${raw}</div>`)("div")
    .text()
    .replace(/\s+/g, " ")
    .replace(/\b(Devamını oku|Read more|The post .*? appeared first on .*?)\.?$/gi, "")
    .trim();

/** Metni cümle sınırını bozmadan belirtilen uzunluğa kısaltır. */
export function cleanExcerpt(text: string, maxLen = 1100): string | null {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return null;
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen);
  const lastEnd = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "));
  if (lastEnd > maxLen * 0.55) return slice.slice(0, lastEnd + 1).trim();
  return `${slice.trim()}…`;
}

const HOOK_RE =
  /(\d{4}|\d+\s*(?:cilt|bölüm|sezon|milyon|yıl|ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık)|duyurdu|açıklandı|yayınlanacak|çıkış tarihi|final|uyarlama|resmi|ilk kez|rekor|başlıyor|dönüyor|türkçe|fragman)/i;

/** Haberin en can alıcı, somut bilgi içeren 1-2 cümlesini seçer. */
export function pickHighlight(text: string, title: string): string | null {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length < 70) return null;
  const sentences = clean
    .split(/(?<=[.!?])\s+/)
    .map((x) => x.trim())
    .filter((x) => x.length >= 45 && x.length <= 360 && fold(x) !== fold(title));
  if (!sentences.length) return null;

  let best = sentences[0];
  let bestScore = -1;
  for (let i = 0; i < Math.min(sentences.length, 10); i++) {
    const s = sentences[i];
    let score = 0;
    if (HOOK_RE.test(s)) score += 3;
    if (/[“"«»]/.test(s)) score += 2;
    if (s.length >= 85 && s.length <= 240) score += 2;
    if (i > 0 && i <= 4) score += 1;
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best;
}

export function isMangaNews(title: string, summary: string | null, categories: string[] = [], dedicated = false): boolean {
  const hay = fold(`${title} ${summary ?? ""} ${categories.join(" ")}`);
  if (NOISE_RE.test(hay)) return false;
  if (dedicated) return true;
  const titleFold = fold(title);
  // Başlıkta doğrudan manga/anime/seri geçiyorsa kesin kabul
  if (MANGA_NEWS_RE.test(titleFold)) return true;
  // Gövdede en az 2 farklı manga/anime eşleşmesi veya güçlü kategori etiketi varsa kabul
  const catFold = fold(categories.join(" "));
  if (/\b(manga|anime|manhwa|webtoon)\b/.test(catFold)) return true;
  const hits = new Set(hay.match(new RegExp(MANGA_NEWS_RE.source, "g")) ?? []);
  return hits.size >= 2;
}

/**
 * Bir haber metninde geçen tüm katalog serilerini (başlık, alias, İngilizce/Türkçe karşılık, mangaka) bulur.
 * En güçlü eşleşmeden başlayarak benzersiz seri ID listesi döner.
 */
export function matchCatalogSeries(title: string, summary: string | null, catalog: CatalogSeriesEntry[], max = 4): number[] {
  const titleHay = ` ${fold(title)} `;
  const fullHay = ` ${fold(`${title} ${summary ?? ""}`)} `;

  // Her alias grubunu katalogdaki eşleşen seri ID'lerine bağla
  const scored = new Map<number, number>();
  const bump = (id: number, pts: number) => scored.set(id, Math.max(scored.get(id) ?? 0, pts));

  for (const c of catalog) {
    const names = [c.title, ...c.aliases].map((n) => fold(n)).filter((k) => k.length >= 4);
    // Kısa başlık (ilk ":" veya "/" öncesi) de eşleşebilsin (örn. "One Piece: Maceraların Doğuşu" → "one piece")
    const shortName = fold(c.title.split(/[:/–-]/)[0] ?? "");
    if (shortName.length >= 5 && !names.includes(shortName)) names.push(shortName);

    // Katalog serisi bir alias grubuna aitse grubun tüm İngilizce/Japonca/mangaka anahtarlarını da ekle
    const expanded = new Set(names);
    // Mangaka adı seriyi gruba sokmaz: "Tatsuki Fujimoto Kısa Hikayeler" bir Chainsaw Man cildi değildir.
    const author = fold(c.author ?? "");
    for (const grp of ALIAS_GROUPS) {
      if (grp.some((g) => g !== author && names.some((n) => n === g || n.startsWith(`${g} `) || g.startsWith(`${n} `)))) {
        for (const g of grp) if (g.length >= 4) expanded.add(g);
      }
    }

    for (const k of expanded) {
      // Serinin kendi adı, gruptan gelen karşılıklardan (İngilizce ad, mangaka) önce gelir.
      const own = names.includes(k) ? 30 : 0;
      if (titleHay.includes(` ${k} `)) {
        bump(c.id, 100 + own + k.length);
      } else if (fullHay.includes(` ${k} `)) {
        bump(c.id, 40 + own + k.length);
      }
    }

    // Mangaka adı eşleşmesi (yalnızca ad+soyad en az 8 karakter ise)
    if (c.author) {
      const a = fold(c.author);
      if (a.length >= 8 && a.includes(" ") && fullHay.includes(` ${a} `)) {
        bump(c.id, titleHay.includes(` ${a} `) ? 70 : 25);
      }
    }
  }

  return [...scored.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([id]) => id);
}

/** Başlığın anlamlı kelime kökleri (Türkçe ekleri yok saymak için ilk 5 harf). */
export const titleWords = (t: string) =>
  new Set(fold(t).split(" ").filter((w) => w.length >= 4 && !/^\d+$/.test(w)).map((w) => w.slice(0, 5)));

/** İki başlık aynı olayı mı anlatıyor? (anlamlı kelimelerin en az yarısı ortak) */
export function isSameStory(a: Set<string>, b: Set<string>): boolean {
  if (!a.size || !b.size) return false;
  let common = 0;
  for (const w of a) if (b.has(w)) common++;
  return common / Math.min(a.size, b.size) >= 0.5;
}

/** Fuar sorgularında yalnızca fuar haberleri; diğer kaynaklarda manga haberleri ve fuar haberleri kabul edilir. */
function acceptNews(feed: FeedDef, topic: "fuar" | null, title: string, summary: string | null, categories: string[]): boolean {
  if (feed.fairOnly) return topic === "fuar";
  return topic === "fuar" || isMangaNews(title, summary, categories, feed.mangaDedicated);
}

export function parseRssXml(xml: string, feed: FeedDef): ParsedNews[] {
  const $ = cheerio.load(xml, { xmlMode: true });
  const out: ParsedNews[] = [];
  $("item, entry").each((_, el) => {
    const c = $(el);
    let title = stripHtml(c.find("title").first().text());
    const link = (c.find("link").first().attr("href") || c.find("link").first().text() || "").trim();
    // Google Haberler: yayıncı adı <source> içinde, başlığın sonunda " - Yayıncı" eki var
    const publisher = feed.kind === "gnews" ? stripHtml(c.find("source").first().text()).slice(0, 60) : "";
    if (publisher && title.endsWith(` - ${publisher}`)) title = title.slice(0, -(publisher.length + 3)).trim();
    if (!title || !/^https?:\/\//i.test(link)) return;

    const rawEncoded = c.find("content\\:encoded, content").first().text() || "";
    const rawDesc = c.find("description, summary").first().text() || "";
    let fullText = stripHtml(rawEncoded.length > rawDesc.length ? rawEncoded : rawDesc);
    // Google Haberler açıklaması yalnızca başlık + yayıncı tekrarıdır: özet olarak kullanılmaz
    if (feed.kind === "gnews") fullText = "";
    const summary = cleanExcerpt(fullText, 1100);
    const highlight = pickHighlight(fullText, title);

    const categories = c.find("category").map((_, cat) => $(cat).text().trim()).get().filter(Boolean);
    const imgFromMedia = c.find("media\\:content, media\\:thumbnail, enclosure").first().attr("url");
    const imgFromHtml = (rawEncoded || rawDesc).match(/<img[^>]+src=["'](https:\/\/[^"']+)["']/i)?.[1];
    const imageUrl = (imgFromMedia && /^https:\/\//.test(imgFromMedia) ? imgFromMedia : imgFromHtml) ?? null;
    const dateRaw = c.find("pubDate, published, updated").first().text().trim();
    const parsedDate = dateRaw ? new Date(dateRaw) : new Date();
    const publishedAt = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    const topic = newsTopic(title, summary, categories);
    if (!acceptNews(feed, topic, title, summary, categories)) return;

    out.push({
      title: title.slice(0, 220),
      summary,
      highlight,
      url: link.slice(0, 500),
      source: publisher || feed.source,
      language: "tr",
      imageUrl,
      publishedAt,
      categories,
      topic,
    });
  });
  return out;
}

type WpPost = {
  link?: string;
  date_gmt?: string;
  date?: string;
  title?: { rendered?: string };
  excerpt?: { rendered?: string };
  content?: { rendered?: string };
  _embedded?: {
    "wp:featuredmedia"?: Array<{ source_url?: string }>;
  };
};

/** WordPress REST API yanıtından Türkçe manga/anime haberlerini ayrıştırır. */
export function parseWpJson(posts: WpPost[], feed: FeedDef): ParsedNews[] {
  const out: ParsedNews[] = [];
  for (const p of posts) {
    const title = stripHtml(p.title?.rendered ?? "");
    const link = (p.link ?? "").trim();
    if (!title || !/^https?:\/\//i.test(link)) continue;

    const rawContent = p.content?.rendered ?? "";
    const rawExcerpt = p.excerpt?.rendered ?? "";
    const fullText = stripHtml(rawContent.length > rawExcerpt.length ? rawContent : rawExcerpt);
    const summary = cleanExcerpt(fullText, 1100);
    const highlight = pickHighlight(fullText, title);

    const topic = newsTopic(title, summary);
    if (!acceptNews(feed, topic, title, summary, [])) continue;

    const featured = p._embedded?.["wp:featuredmedia"]?.[0]?.source_url;
    const imgFromHtml = rawContent.match(/<img[^>]+src=["'](https:\/\/[^"']+)["']/i)?.[1];
    const imageUrl = (featured && /^https:\/\//.test(featured) ? featured : imgFromHtml) ?? null;

    const rawDate = p.date_gmt ? `${p.date_gmt}Z` : p.date ?? "";
    const parsed = rawDate ? new Date(rawDate) : new Date();
    const publishedAt = Number.isNaN(parsed.getTime()) ? new Date() : parsed;

    out.push({
      title: title.slice(0, 220),
      summary,
      highlight,
      url: link.slice(0, 500),
      source: feed.source,
      language: "tr",
      imageUrl,
      publishedAt,
      categories: [],
      topic,
    });
  }
  return out;
}

/** Tüm Türkçe RSS ve WP REST API kaynaklarını çekip katalog serileriyle eşleştirerek kaydeder. */
export async function ingestNews(): Promise<{ added: number; updated: number; checked: number; matched: number }> {
  const db = await getDb();
  // İngilizce haber kalıntılarını ve ilgisiz gürültü haberlerini temizle
  await db.delete(s.newsItems).where(eq(s.newsItems.language, "en"));

  const catalog = await rows<CatalogSeriesEntry>(sql`
    SELECT s.id, s.title, s.aliases, s.author
    FROM series s
    JOIN publishers p ON p.id = s.publisher_id AND p.allowed
    ORDER BY s.popularity DESC, s.id ASC`);

  let added = 0, updated = 0, checked = 0, matched = 0;
  const seenUrls = new Set<string>();
  // Aynı olayı anlatan farklı yayıncı haberleri (Google Haberler) tek habere indirilir
  const recentTitles = (await rows<{ title: string }>(sql`
    SELECT title FROM news_items WHERE topic = 'fuar'`)).map((r) => titleWords(r.title));

  for (const feed of NEWS_FEEDS) {
    try {
      const isWp = feed.kind === "wp";
      const res = await fetch(feed.url, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: isWp ? "application/json" : "application/rss+xml, application/xml, text/xml",
        },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) continue;

      const items = (isWp ? parseWpJson((await res.json()) as WpPost[], feed) : parseRssXml(await res.text(), feed))
        .slice(0, feed.limit ?? 25);

      checked += items.length;
      for (const item of items) {
        if (seenUrls.has(item.url)) continue;
        seenUrls.add(item.url);
        if (feed.kind === "gnews") {
          const words = titleWords(item.title);
          if (recentTitles.some((w) => isSameStory(w, words))) continue;
          recentTitles.push(words);
        }

        const hash = createHash("sha1").update(item.url).digest("hex").slice(0, 7);
        const slug = `${slugify(item.title).slice(0, 65) || "haber"}-${hash}`;
        const matches = matchCatalogSeries(item.title, item.summary, catalog, 1);
        const seriesId = matches[0] ?? null;
        if (seriesId) matched++;

        const resRow = await db
          .insert(s.newsItems)
          .values({
            slug,
            title: item.title,
            summary: item.summary,
            highlight: item.highlight,
            url: item.url,
            source: item.source,
            language: "tr",
            imageUrl: item.imageUrl,
            seriesId,
            topic: item.topic,
            publishedAt: item.publishedAt,
          })
          .onConflictDoUpdate({
            target: s.newsItems.url,
            set: {
              summary: sql`CASE WHEN coalesce(length(${s.newsItems.summary}), 0) < coalesce(length(${item.summary}), 0) THEN ${item.summary} ELSE ${s.newsItems.summary} END`,
              highlight: sql`coalesce(${s.newsItems.highlight}, ${item.highlight})`,
              imageUrl: sql`coalesce(${s.newsItems.imageUrl}, ${item.imageUrl})`,
              seriesId: sql`coalesce(${s.newsItems.seriesId}, ${seriesId})`,
              topic: sql`coalesce(${s.newsItems.topic}, ${item.topic})`,
            },
          })
          .returning({ id: s.newsItems.id, isNew: sql<boolean>`(xmax = 0)` });

        if (resRow[0]?.isNew) added++;
        else if (resRow.length) updated++;
      }
    } catch (e) {
      console.error(`Haber kaynağı alınamadı (${feed.source}):`, e instanceof Error ? e.message : e);
    }
  }

  // Var olan eşleşmemiş haberler için de yeni katalog serilerini/aliaslarını tarayıp bağla, gürültüyü temizle
  const existing = await rows<{ id: number; title: string; summary: string | null; seriesId: number | null; topic: string | null }>(sql`
    SELECT id, title, summary, series_id AS "seriesId", topic FROM news_items WHERE language = 'tr'`);
  for (const row of existing) {
    if (NOISE_RE.test(fold(`${row.title} ${row.summary ?? ""}`))) {
      await db.delete(s.newsItems).where(eq(s.newsItems.id, row.id));
      continue;
    }
    // Fuar sınıflandırıcısı güncellendiğinde eski haberleri de yeniden etiketle
    const topic = newsTopic(row.title, row.summary);
    if (topic !== row.topic) {
      await db.update(s.newsItems).set({ topic }).where(eq(s.newsItems.id, row.id));
    }
    // Eşleştirici düzeltildiğinde eskiden yanlış seriye bağlanan haberler de düzelsin.
    const m = matchCatalogSeries(row.title, row.summary, catalog, 1);
    if (m[0] && m[0] !== row.seriesId) {
      await db.update(s.newsItems).set({ seriesId: m[0] }).where(eq(s.newsItems.id, row.id));
      matched++;
    }
  }

  return { added, updated, checked, matched };
}
