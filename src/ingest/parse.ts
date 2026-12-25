import { fold } from "@/lib/text";
import type { RawItem } from "./adapters";

export type ParsedTitle = { series: string; aliases: string[]; number: number | null; label: string | null };

const PATTERNS = [
  /(?<![\d.,])(\d{1,3})\s*\.\s*(?:cilt|c[iı]lt|sayı)(?![a-zçğıöşü])/iu,
  /(?<![a-zçğıöşü])(?:cilt|c[iı]lt|sayı)\s*[-–:.#]?\s*(\d{1,3})(?!\d)/iu,
  /(?<![\d.,])(\d{1,3})\s*\.?\s*(?:cilt|c[iı]lt|sayı|kitap|bölüm)(?![a-zçğıöşü])/iu,
  /(?<![a-zçğıöşü])(?:kitap|bölüm)\s*[-–:.#]?\s*(\d{1,3})(?!\d)/iu,
  /(?<![a-z])(?:vol(?:ume)?|v)\s*[-.:]?\s*(\d{1,3})(?!\d)/iu,
  /#\s*(\d{1,3})(?!\d)/u,
  /[\s-](\d{1,3})\s*$/u,
  /\s(\d{1,3})\s*(?=[-–/:(])/u,
];
/** İki cildi bir arada basan ürünler: "Dragon Ball 25-26", "Cilt 1 - 2", "7.ve 8.Cilt", "Another 1. ve 2. Dönem", "Another 3.&4. Dönem" */
const RANGE = /(?:(?<![a-zçğıöşü])(?:cilt|dönem|kitap|bölüm)\s*[-–:]?\s*|(?<=\s))(\d{1,3})\s*\.?\s*(?:-|–|&|ve)\s*(\d{1,3})(?:\s*\.?\s*(?:cilt|dönem|kitap|bölüm))?\s*$/iu;

const trimSep = (s: string) => s.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").replace(/^[\s\-–:/,.]+|[\s\-–:/,(]+$/g, "").trim();

/** "Ölüm Defteri / Death Note 1" → seri, takma adlar, cilt no */
const ORDINALS = ["birinci", "ikinci", "üçüncü", "dördüncü", "beşinci", "altıncı", "yedinci", "sekizinci", "dokuzuncu", "onuncu"];
const ORDINAL = new RegExp(`(${ORDINALS.join("|")})\\s+(?:cilt|kitap|bölüm|dönem)`, "u");

export function parseTitle(title: string): ParsedTitle {
  const low = title.toLocaleLowerCase("tr-TR");
  const ord = ORDINAL.exec(low);
  // Küçük harfe çevirme uzunluğu değiştirmediyse konum güvenlidir.
  if (ord && low.length === title.length)
    title = `${title.slice(0, ord.index)}${ORDINALS.indexOf(ord[1]) + 1}. Cilt${title.slice(ord.index + ord[0].length)}`;
  let number: number | null = null;
  let label: string | null = null;
  const range = RANGE.exec(title);
  if (range && Number(range[2]) === Number(range[1]) + 1) {
    number = Number(range[1]);
    label = `${range[1]}-${range[2]}`;
  }
  let before = title;
  let after = "";
  if (range && label) {
    before = title.slice(0, range.index);
    after = title.slice(range.index + range[0].length);
  } else for (const p of PATTERNS) {
    const m = p.exec(title);
    if (!m) continue;
    number = Number(m[1]);
    before = title.slice(0, m.index);
    after = title.slice(m.index + m[0].length);
    break;
  }
  const base = trimSep(before) || trimSep(after);
  const parts = base.split(/\s+\/\s+/).map(trimSep).filter(Boolean);
  return { series: parts.join(" / ") || trimSep(title), aliases: parts.length > 1 ? parts : [], number, label };
}

const EXCLUDE = /\b(art ?book|sanat kitabi|sanati|roman|light novel|novel|boyama|cizim|cizmeyi|cizin|nasil cizilir|ajanda|defter|poster|figur|kutulu|kutu|set|seti|takim|rehber|guide|box|ansiklopedi|takvim|fasikul|dergi)\b/;

/** Mağazaların manga kategorisine koyduğu, manga olmayan (Batı) çizgi romanlar. */
const COMICS = /\b(spider man|minik gotham|black hammer|conan|crossover|lady killer|paper girls|marvel comics|dark souls|miraculous|thor|x men|avengers|star wars)\b/;

/** Yayınevinin kutulu seti: "JoJo Part 1 + Part 2 Bunkobon Kutulu Set", "Berserk Kutu Seti". Mağazanın 1-5 paketleri sayılmaz. */
const BOX = /\b(kutulu|kutu|box ?set|boxset)\b/;
/** Kutulu setlerde de manga olmadığını gösteren sözcükler. */
const SET_EXCLUDE = /\b(art ?book|sanat kitabi|sanati|roman|light novel|novel|boyama|cizim|cizmeyi|cizin|nasil cizilir|ajanda|defter|poster|figur|rehber|guide|ansiklopedi|takvim|fasikul|dergi|kartpostal seti|kart seti|bardak|kupa)\b/;
export const isBoxSet = (title: string) => BOX.test(fold(title));

export type ParsedBoxSet = { series: string; label: string; number: number };
/** Setin adını taşımayan, seri adının bittiğini gösteren sözcükler (fold edilmiş). */
const SET_WORD = /^(part|parca|bolum|kutulu|kutu|box|boxset|set|seti|bunkobon|sert|ciltli|bez|ozel|koleksiyon|koleksiyoner|edisyon|deluxe|limited|cilt|c[iı]lt|vol|volume|tam|komple|[0-9]+.*|[+&\-–(]|ve)$/;
/** "JoJo Part 1 + Part 2 Bunkobon Kutulu Set" → { series: "JoJo", label: "Part 1 + Part 2 Bunkobon Kutulu Set", number: 1 } */
export function parseBoxSet(title: string): ParsedBoxSet {
  const words = title.replace(/\s+/g, " ").trim().split(" ");
  let n = words.findIndex((w, i) => i > 0 && SET_WORD.test(fold(w) || w));
  if (n < 0) n = words.length;
  const series = trimSep(words.slice(0, n).join(" ")) || trimSep(title);
  const rest = words.slice(n).join(" ").replace(/^[\s\-–:/,]+/, "").trim();
  const label = rest && BOX.test(fold(rest)) ? rest : `${rest ? `${rest} ` : ""}Kutu Set`.trim();
  const first = rest.match(/(?<![\d.,])(\d{1,3})(?!\d)/);
  return { series, label, number: first ? Math.max(1, Number(first[1])) : 1 };
}

export type FilterResult = { ok: boolean; reason?: string };
/** Yayınevinden bağımsız kontroller; yayınevi izin listesi ayrıca uygulanır. */
export function mangaFilter(i: RawItem): FilterResult {
  if (!fold(i.category).includes("manga")) return { ok: false, reason: "kategori" };
  if (i.language && !fold(i.language).startsWith("turkce")) return { ok: false, reason: "dil" };
  const t = fold(i.title);
  if (BOX.test(t)) {
    if (SET_EXCLUDE.test(t)) return { ok: false, reason: "tür" };
    if (COMICS.test(t) && !t.includes("manga")) return { ok: false, reason: "çizgi roman" };
    return { ok: true };
  }
  if (EXCLUDE.test(t)) return { ok: false, reason: "tür" };
  if (COMICS.test(t) && !t.includes("manga")) return { ok: false, reason: "çizgi roman" };
  if (/bir arada/.test(t) || /\b\d+ (kitap|cilt) (bir|set|takim)/.test(t)) return { ok: false, reason: "çoklu paket" };
  return { ok: true };
}

const STOP = new Set(["cocuk", "yayinlari", "yayinevi", "yayincilik", "yayin", "yayinlar", "kitap", "kitaplar", "kitaplari", "kitabevi", "comics"]);
/** "ATHİCA YAYINLARI" ve "Athica" aynı anahtarı verir. */
export function publisherKey(name: string): string {
  const w = fold(name).split(" ");
  return (w.filter((x) => !STOP.has(x)).join("") || w.join(""));
}

/** Seri karşılaştırma anahtarı (yaygın mağaza yazım hatalarını normalize eder) */
export const seriesKey = (s: string) =>
  fold(s.replace(/s\*?gara/gi, "sigara").replace(/hayelet/gi, "hayalet"))
    .replace(/^the /, "")
    .replace(/ /g, "") || fold(s);

/** Sayıdan sonra gelirse o sayı cilt numarası değildir: "3 Adet", "10 Yıl". */
const UNIT = /^(adet|kitap|cilt|yil|yas|bin|gun|kisi|kisilik|parca|lu|li|in|inci|uncu)\b/;
/**
 * Cilt numarası ortada kalan ya da sonuna yazar adı eklenen başlıkları bilinen seriye bağlar:
 * "Noragami 5 Başıboş Tanrı" → Noragami 5, "GYO Junji İto" → GYO. Birden çok seriye uyarsa karar vermez.
 */
export function resolveKnownSeries<T extends { id: number; title: string; aliases: string[]; author: string | null }>(
  title: string,
  pool: T[],
): { series: T; number: number | null } | null {
  const named = (key: string, author = false) => pool.filter((x) => [x.title, ...x.aliases].some((n) => {
    const k = seriesKey(n);
    return k.length > 2 && (author ? !!x.author && key === k + seriesKey(x.author) : key === k);
  }));
  for (const m of title.matchAll(/\s[-–:]?\s*(\d{1,3})\s+(?=[-–:]?\s*\p{L})/gu)) {
    const left = trimSep(title.slice(0, m.index));
    if (!left || UNIT.test(fold(title.slice(m.index + m[0].length)))) continue;
    const hit = named(seriesKey(left));
    if (hit.length === 1) return { series: hit[0], number: Number(m[1]) };
  }
  const hit = named(seriesKey(title), true);
  return hit.length === 1 ? { series: hit[0], number: null } : null;
}

/** 0..1 benzerlik (Dice, harf ikilileri) */
export function similarity(a: string, b: string): number {
  const x = seriesKey(a), y = seriesKey(b);
  if (x === y) return 1;
  if (x.length < 2 || y.length < 2) return 0;
  const grams = (s: string) => {
    const m = new Map<string, number>();
    for (let i = 0; i < s.length - 1; i++) m.set(s.slice(i, i + 2), (m.get(s.slice(i, i + 2)) ?? 0) + 1);
    return m;
  };
  const gx = grams(x);
  let hit = 0;
  for (const [g, n] of grams(y)) hit += Math.min(n, gx.get(g) ?? 0);
  return (2 * hit) / (x.length + y.length - 2);
}

/** Biri diğerinin kelimelerini tümüyle içeriyorsa (ör. "Death Note" ⊂ "Ölüm Defteri / Death Note") */
export function contains(a: string, b: string): boolean {
  const [s, l] = [fold(a), fold(b)].sort((x, y) => x.length - y.length);
  return s.length >= 4 && ` ${l} `.includes(` ${s} `);
}

export const isbn13 = (s: string | null | undefined): string | null => {
  const d = (s ?? "").replace(/\D/g, "");
  if (d.length !== 13 || !/^97[89]/.test(d)) return null;
  const sum = [...d].reduce((n, c, i) => n + Number(c) * (i % 2 ? 3 : 1), 0);
  return sum % 10 === 0 ? d : null;
};
