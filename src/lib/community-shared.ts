/**
 * Topluluk özellikleri için saf yardımcılar (sunucu ve tarayıcıda çalışır, veritabanına dokunmaz).
 */

export const LIMITS = {
  review: 2000,
  post: 3000,
  threadTitle: 140,
  threadBody: 5000,
  reportDetails: 500,
} as const;

/** Geçerli kullanıcı adı: 3–24 karakter; küçük harf, rakam, tire, alt çizgi ve nokta (nokta ile başlayıp bitemez, ardışık '..' olamaz). */
export const HANDLE_RE = /^(?=.{3,24}$)(?!.*\.\.)[a-z0-9_-][a-z0-9._-]*[a-z0-9_-]$/;
export const isValidHandle = (v: string): boolean => HANDLE_RE.test(v);

/** Değerlendirme eksenleri (hepsi 1–5, hepsi isteğe bağlı). */
export const AXES = [
  { key: "rTranslation", label: "Çeviri", hint: "Akıcılık, terim tutarlılığı, yazım" },
  { key: "rPrint", label: "Baskı / kâğıt", hint: "Kâğıt kalitesi, mürekkep, cilt" },
  { key: "rCover", label: "Kapak", hint: "Kapak tasarımı ve sırt uyumu" },
  { key: "rValue", label: "Fiyatına değer", hint: "Bu fiyata alınır mı?" },
] as const;
export type AxisKey = (typeof AXES)[number]["key"];
export type Ratings = Record<AxisKey, number | null>;

/** Boş yorum kutusu yerine sorulan yönlendirici sorular. */
export const REVIEW_PROMPTS = [
  "Bu cildin çevirisi nasıldı? Terimler önceki ciltlerle tutarlı mı?",
  "Kâğıt ve baskı kalitesi beklentini karşıladı mı?",
  "Bu ciltte en çok hangi sahne aklında kaldı? (Spoiler varsa işaretle!)",
  "Önceki baskıyla ya da orijinaliyle karşılaştırınca nasıl?",
  "Bu cildi kime önerirsin?",
] as const;

export const REPORT_REASONS = [
  ["spoiler", "İşaretlenmemiş spoiler"],
  ["hakaret", "Hakaret, taciz ya da nefret söylemi"],
  ["korsan", "Korsan / izinsiz okuma bağlantısı"],
  ["spam", "Spam ya da reklam"],
  ["kisisel", "Kişisel bilgi paylaşımı"],
  ["diger", "Diğer (hukuka aykırı içerik vb.)"],
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number][0];
export const isReportReason = (v: unknown): v is ReportReason =>
  typeof v === "string" && REPORT_REASONS.some(([k]) => k === v);

/** Metni temizler: kontrol karakterleri atılır, satır sonları korunur, 2'den fazla boş satır birleştirilir. */
export function cleanText(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return v
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    // Bileşik emojilerdeki (👩‍🚀, ❤️‍🔥) görünmez birleştirici korunur; başka yerdeki görünmez karakterler atılır.
    .replace(/\uE000/g, "")
    .replace(/(\p{Extended_Pictographic}[\uFE0F\u{1F3FB}-\u{1F3FF}]?)\u200D(?=\p{Extended_Pictographic})/gu, "$1\uE000")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "")
    .replace(/\uE000/g, "\u200D")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}

/** 1–5 arası tamsayı puan; aksi hâlde null. */
export function cleanRating(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
}

/** Bir incelemenin genel puanı (verilen eksenlerin ortalaması, 1 ondalık). */
export function overallRating(r: Partial<Ratings>): number | null {
  const vals = AXES.map((a) => r[a.key]).filter((x): x is number => typeof x === "number");
  if (!vals.length) return null;
  return Math.round((vals.reduce((s, x) => s + x, 0) / vals.length) * 10) / 10;
}

/* ---------- İçerik denetimi ---------- */

const URL_RE = /\b((?:https?:\/\/|www\.)[^\s<>()]+|[a-z0-9][a-z0-9-]{1,62}\.(?:com|net|org|xyz|io|me|co|tr|site|online|club|top|to|cc|tv|info|biz|app)(?:\.tr)?(?![a-z0-9-])(?:\/[^\s<>()]*)?)/gi;

/**
 * İzinsiz okuma (korsan) sitelerinin alan adı kalıpları. Yalnızca BAĞLANTILARA uygulanır;
 * "manga okumak" gibi düz cümleler engellenmez. Alan adı değişse de isim kalıpları aynı kalır.
 */
const PIRACY_HOST = [
  /manga[-_.]?(oku|denizi|sehri|tr\b|kakalot|nato|fire|dex|park|reader|panda|fox|here|buddy|see|hub|world|bat|plus|kio|go\b|online)/i,
  /(oku|read|free)[-_.]?manga/i,
  /webtoon[-_.]?(oku|tr\b|xyz|online)/i,
  /scans?\b|scanlat/i,
  /tortuga|turkmanga|serimanga|mangawt|asurascans|reaperscans|flamescans|bato\.?to|nhentai|anime-?izle/i,
];
/** Bağlantısız da olsa açık indirme yönlendirmesi. */
const PIRACY_TEXT = /\b(pdf|cbz|cbr)\W{0,3}(indir|link|linki)\b|\b(indir|download)\W{0,3}(pdf|cbz|cbr)\b/i;

/** Sık kullanılan ağır küfür ve hakaretler (tam kelime eşleşmesi; yanlış pozitif olmasın diye kısa tutuldu). */
const PROFANITY = [
  "amına", "amina", "amcık", "amcik", "orospu", "orosbu", "piç", "siktir", "sikerim", "sikeyim", "siktiğim",
  "yarrak", "yarak", "götveren", "ibne", "pezevenk", "kahpe", "şerefsiz", "gavat", "kancık", "sürtük", "oç",
];
const foldTr = (s: string) => s.toLocaleLowerCase("tr").replace(/[^a-zçğıöşü0-9\s]/g, " ");

export type ModerationIssue = "piracy" | "profanity" | "links" | "shouting" | "empty";
export const MODERATION_MESSAGE: Record<ModerationIssue, string> = {
  piracy: "İzinsiz okuma/indirme sitelerine bağlantı ya da yönlendirme paylaşılamaz. Lütfen yalnızca yasal kaynakları öner.",
  profanity: "Mesajında hakaret ya da küfür var. Topluluk kurallarımız gereği bu şekilde yayınlanamaz.",
  links: "Bir mesajda en fazla 2 bağlantı paylaşabilirsin.",
  shouting: "Mesajın neredeyse tamamı büyük harf. Lütfen normal yaz.",
  empty: "Mesaj boş olamaz.",
};

export function findLinks(text: string): string[] {
  return text.match(URL_RE) ?? [];
}

/** Yayın öncesi otomatik denetim. İlk sorunu döner; sorun yoksa null. */
export function moderate(text: string): ModerationIssue | null {
  const t = text.trim();
  if (!t) return "empty";
  const links = findLinks(t);
  if (PIRACY_TEXT.test(t) || links.some((l) => PIRACY_HOST.some((re) => re.test(l)))) return "piracy";
  if (links.length > 2) return "links";
  const words = new Set(foldTr(t).split(/\s+/).filter(Boolean));
  if (PROFANITY.some((w) => words.has(w))) return "profanity";
  const letters = t.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü]/g, "");
  if (letters.length >= 25 && letters.replace(/[^A-ZÇĞİÖŞÜ]/g, "").length / letters.length > 0.8) return "shouting";
  return null;
}

/* ---------- Spoiler kalkanı ---------- */

/**
 * spoilerUpTo: null → spoiler yok; 0 → genel spoiler (her zaman gizli); N → serinin N. cildine kadar spoiler.
 * readUpTo: okuyucunun bu seride okundu işaretlediği en yüksek cilt numarası (yoksa 0).
 * Kendi yazdığın içerik hiçbir zaman gizlenmez.
 */
export function spoilerHidden(spoilerUpTo: number | null | undefined, readUpTo: number, isAuthor = false): boolean {
  if (isAuthor || spoilerUpTo === null || spoilerUpTo === undefined) return false;
  if (spoilerUpTo <= 0) return true;
  return readUpTo < spoilerUpTo;
}

export function spoilerLabel(spoilerUpTo: number | null | undefined): string | null {
  if (spoilerUpTo === null || spoilerUpTo === undefined) return null;
  return spoilerUpTo > 0 ? `${spoilerUpTo}. cilde kadar spoiler` : "Spoiler içerir";
}

/** Formdan spoiler alanı: "" → null, "genel" → 0, sayı → 1..max. */
export function cleanSpoiler(v: unknown, max = 999): number | null {
  if (v === "genel" || v === "0") return 0;
  const n = typeof v === "string" && v.trim() ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
}

/* ---------- Biçim ---------- */

const RTF = new Intl.RelativeTimeFormat("tr", { numeric: "auto" });
/** "3 dakika önce", "dün", "2 hafta önce" … */
export function timeAgo(iso: string | Date, now = new Date()): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const sec = Math.round((d.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(sec);
  if (abs < 45) return "az önce";
  if (abs < 3600) return RTF.format(Math.round(sec / 60), "minute");
  if (abs < 86_400) return RTF.format(Math.round(sec / 3600), "hour");
  if (abs < 7 * 86_400) return RTF.format(Math.round(sec / 86_400), "day");
  if (abs < 30 * 86_400) return RTF.format(Math.round(sec / (7 * 86_400)), "week");
  if (abs < 365 * 86_400) return RTF.format(Math.round(sec / (30 * 86_400)), "month");
  return RTF.format(Math.round(sec / (365 * 86_400)), "year");
}

export const THREAD_KIND_LABEL: Record<string, string> = {
  discussion: "Tartışma",
  release: "Çıkış günü",
  question: "Sahiplerine soru",
  club: "Ayın Serisi",
};
