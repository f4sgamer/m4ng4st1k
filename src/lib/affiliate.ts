import { affiliateUrl } from "./pricing";
import { fold } from "./text";

export type AffiliatePartnerConfig = {
  id: number;
  slug: string;
  name: string;
  homepage: string;
  searchTemplate: string;
  tagParam: string | null;
  trackingTag: string | null;
  affiliateTemplate: string | null;
  badge: string | null;
  directLink: boolean;
  active: boolean;
  sortOrder: number;
};

export type MarketplaceLink = {
  slug: string;
  name: string;
  badge: string;
  href: string;
  /** True olduğunda link doğrudan hedef pazaryerine gider (ör. Amazon uyumluluğu); tıklama sendBeacon ile sayılır. */
  directLink: boolean;
  /** True olduğunda arama sayfası yerine doğrulanmış doğrudan ürün sayfasına (/dp/ASIN) gider. */
  directProduct?: boolean;
  /** Ortaklık kodu / şablonu tanımlı mı? */
  configured: boolean;
  volumeId?: number;
  seriesId?: number;
  source: "volume" | "series" | "oop";
};

/**
 * Pazaryeri araması için temiz ve isabetli Türkçe manga sorgusu üretir.
 * Başlıktaki ayırıcıları (`/`, `|`, ` - `) temizler ki arama motoru kelimeleri yanlış ayırmasın.
 * Örn: ("Your Lie in April / Nisan Yalanı", 1, null) → "Your Lie in April Nisan Yalanı 1 manga"
 *      ("Berserk", 1, null) → "Berserk 1 manga"
 *      ("Death Note", 0, null) → "Death Note manga"
 */
export function buildMangaSearchQuery(input: {
  seriesTitle: string;
  number?: number | null;
  label?: string | null;
}): string {
  const title = input.seriesTitle
    .replace(/[\/|]+/g, " ")
    .replace(/\s+[–—-]\s+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const volPart = input.label?.trim() || (input.number && input.number > 0 ? String(input.number) : "");
  const parts = [title];
  if (volPart) parts.push(volPart);
  if (!/\bmanga\b/i.test(fold(title))) parts.push("manga");
  return parts.join(" ").trim();
}

/**
 * 10 karakterli Amazon ASIN veya kitap ISBN-10 kodunu doğrular ve büyük harfe normalize eder.
 * Örn: "6257586496", "625758650X", "B0FMK7H6HQ"
 */
export function normalizeAmazonAsin(raw: string | null | undefined): string | null {
  const clean = (raw ?? "").replace(/[\s-]+/g, "").toUpperCase();
  if (!/^(?:\d{9}[\dX]|B[0-9A-Z]{9})$/.test(clean)) return null;
  return clean;
}

/** Geçerli bir ISBN-10 kodunu 978 önekli ISBN-13'e dönüştürür (ör. 6257586496 → 9786257586498). */
export function isbn10ToIsbn13(raw: string | null | undefined): string | null {
  const clean = (raw ?? "").replace(/[\s-]+/g, "").toUpperCase();
  if (!/^\d{9}[\dX]$/.test(clean)) return null;
  let sum10 = 0;
  for (let i = 0; i < 9; i++) sum10 += Number(clean[i]) * (10 - i);
  sum10 += clean[9] === "X" ? 10 : Number(clean[9]);
  if (sum10 % 11 !== 0) return null;

  const base = `978${clean.slice(0, 9)}`;
  let sum13 = 0;
  for (let i = 0; i < 12; i++) sum13 += Number(base[i]) * (i % 2 ? 3 : 1);
  const check = (10 - (sum13 % 10)) % 10;
  return `${base}${check}`;
}

/** Geçerli bir 978 önekli ISBN-13 kodunu ISBN-10'a dönüştürür (ör. 9786257586498 → 6257586496). */
export function isbn13ToIsbn10(raw: string | null | undefined): string | null {
  const clean = (raw ?? "").replace(/\D/g, "");
  if (clean.length !== 13 || !clean.startsWith("978")) return null;
  let sum13 = 0;
  for (let i = 0; i < 13; i++) sum13 += Number(clean[i]) * (i % 2 ? 3 : 1);
  if (sum13 % 10 !== 0) return null;

  const core = clean.slice(3, 12);
  let sum10 = 0;
  for (let i = 0; i < 9; i++) sum10 += Number(core[i]) * (10 - i);
  const rem = (11 - (sum10 % 11)) % 11;
  return `${core}${rem === 10 ? "X" : String(rem)}`;
}

/** Yalnızca Amazon'un resmi kısa link alan adını (https://amzn.to/...) kabul eder (SSRF koruması). */
export function isAmznShortUrl(raw: string): boolean {
  const parsed = URL.parse(raw.trim());
  if (!parsed || parsed.protocol !== "https:") return false;
  if (parsed.hostname.toLowerCase() !== "amzn.to") return false;
  return /^\/[A-Za-z0-9]{4,20}\/?$/.test(parsed.pathname);
}

/**
 * Amazon.com.tr ürün URL'sinden veya doğrudan girilen ASIN'den 10 karakterli ASIN'i çıkarır.
 * Desteklenen biçimler: `/dp/ASIN`, `/gp/product/ASIN`, `/gp/aw/d/ASIN`, `/exec/obidos/ASIN/ASIN` veya çıplak ASIN.
 */
export function extractAmazonAsin(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const direct = normalizeAmazonAsin(trimmed);
  if (direct) return direct;

  const parsed = URL.parse(trimmed);
  if (!parsed || (parsed.protocol !== "https:" && parsed.protocol !== "http:")) return null;
  const host = parsed.hostname.toLowerCase();
  if (host !== "amazon.com.tr" && !host.endsWith(".amazon.com.tr")) return null;

  const patterns = [
    /\/dp\/([A-Za-z0-9]{10})(?:[/?#]|$)/i,
    /\/gp\/product\/([A-Za-z0-9]{10})(?:[/?#]|$)/i,
    /\/gp\/aw\/d\/([A-Za-z0-9]{10})(?:[/?#]|$)/i,
    /\/exec\/obidos\/ASIN\/([A-Za-z0-9]{10})(?:[/?#]|$)/i,
  ];
  for (const re of patterns) {
    const m = re.exec(parsed.pathname);
    if (m) return normalizeAmazonAsin(m[1]);
  }
  return null;
}

export type AmazonImportRow = {
  /** İsteğe bağlı hedef cilt tanımlayıcı: cilt slug'ı, mangastik URL'si veya 13 haneli ISBN. */
  targetSlug: string | null;
  targetIsbn: string | null;
  /** Çözümlenecek kısa link (https://amzn.to/...) veya doğrudan ASIN. */
  shortUrl: string | null;
  asin: string | null;
  raw: string;
};

function parseVolumeTargetToken(token: string): { slug: string | null; isbn: string | null } {
  const clean = token.trim();
  if (!clean) return { slug: null, isbn: null };

  const digits = clean.replace(/[\s-]+/g, "");
  if (/^97[89]\d{10}$/.test(digits)) {
    return { slug: null, isbn: digits };
  }

  const fromUrl = clean.match(/\/manga\/([a-z0-9-]+)(?:[/?#]|$)/i);
  if (fromUrl) {
    return { slug: fromUrl[1].toLowerCase(), isbn: null };
  }

  if (/^[a-z0-9]+(?:-[a-z0-9]+)+$/i.test(clean)) {
    return { slug: clean.toLowerCase(), isbn: null };
  }

  return { slug: null, isbn: null };
}

/**
 * Toplu Amazon ürün linki satırını ayrıştırır.
 * Desteklenen satır biçimleri:
 * - `https://amzn.to/3Xttbls` (ISBN-10 → ISBN-13 ile otomatik eşleşir)
 * - `https://www.amazon.com.tr/.../dp/6257586496?...` (otomatik eşleşir)
 * - `6257586496` (otomatik eşleşir)
 * - `your-lie-in-april-nisan-yalani-cilt-1 https://amzn.to/3Xttbls`
 * - `https://mangastik.com/manga/berserk-cilt-1 | https://amzn.to/xxxx`
 * - `9786257586498, https://www.amazon.com.tr/dp/B0XXXXXXXX`
 */
export function parseAmazonImportLine(line: string): AmazonImportRow | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) return null;

  const tokens = trimmed.split(/[\s|,;\t]+/).map((t) => t.trim()).filter(Boolean);
  if (!tokens.length) return null;

  let shortUrl: string | null = null;
  let asin: string | null = null;
  let targetSlug: string | null = null;
  let targetIsbn: string | null = null;

  for (const tok of tokens) {
    if (!shortUrl && isAmznShortUrl(tok)) {
      shortUrl = tok;
      continue;
    }
    if (!asin) {
      const foundAsin = extractAmazonAsin(tok);
      if (foundAsin) {
        asin = foundAsin;
        continue;
      }
    }
    if (!targetSlug && !targetIsbn) {
      const target = parseVolumeTargetToken(tok);
      if (target.slug || target.isbn) {
        targetSlug = target.slug;
        targetIsbn = target.isbn;
      }
    }
  }

  return { targetSlug, targetIsbn, shortUrl, asin, raw: trimmed };
}

/**
 * Ortaklık şablonunu doğrular:
 * - Boş geçilebilir (sadece trackingTag veya varsayılan arama URL'si kullanılır)
 * - `?anahtar=deger` sorgu parametresi ekleme biçimi
 * - `https://...` (isteğe bağlı `{url}`, `{raw_url}` veya `{query}` yer tutuculu, ya da ty.gl / app.hb.biz sabit koleksiyon linki)
 */
export function validateAffiliateTemplate(
  raw: string,
  options: { allowFixedUrl?: boolean } = {},
): string | null {
  const tpl = raw.trim();
  if (!tpl) return null;
  if (tpl.length > 500) return "Şablon en fazla 500 karakter olabilir.";

  if (tpl.startsWith("?")) {
    const params = new URLSearchParams(tpl.slice(1));
    if ([...params.keys()].filter(Boolean).length === 0) {
      return "Sorgu şablonu en az bir parametre içermeli (ör. ?tag=mangastik-21).";
    }
    return null;
  }

  const probe = tpl
    .replaceAll("{url}", "https%3A%2F%2Fornek.com")
    .replaceAll("{raw_url}", "https://ornek.com")
    .replaceAll("{query}", "berserk");
  const parsed = URL.parse(probe);
  if (!parsed || parsed.protocol !== "https:") {
    return "Şablon https:// ile başlamalı ya da ?param=deger biçiminde olmalı.";
  }

  const hasPlaceholder = tpl.includes("{url}") || tpl.includes("{raw_url}") || tpl.includes("{query}");
  if (!hasPlaceholder && !options.allowFixedUrl) {
    return "Mağaza şablonu {url} yer tutucusu içermeli veya ?param=deger biçiminde olmalı.";
  }
  return null;
}

/** Doğrulanmış Amazon.com.tr ASIN kodu için doğrudan ürün ortaklık URL'si üretir (`https://www.amazon.com.tr/dp/ASIN?tag=...`). */
export function buildAmazonProductUrl(
  partner: Pick<AffiliatePartnerConfig, "homepage" | "tagParam" | "trackingTag" | "affiliateTemplate">,
  asinRaw: string,
): string | null {
  const asin = normalizeAmazonAsin(asinRaw);
  if (!asin) return null;

  let baseUrl: string;
  try {
    const origin = new URL(partner.homepage).origin;
    const parsed = new URL(`/dp/${asin}`, origin);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const tagParam = partner.tagParam?.trim();
    const trackingTag = partner.trackingTag?.trim();
    if (tagParam && trackingTag) {
      parsed.searchParams.set(tagParam, trackingTag);
    }
    baseUrl = parsed.href;
  } catch {
    return null;
  }

  const tpl = partner.affiliateTemplate?.trim();
  if (!tpl) return baseUrl;
  if (tpl.startsWith("?") || tpl.includes("{url}") || tpl.includes("{raw_url}")) {
    return affiliateUrl(baseUrl, tpl);
  }
  return baseUrl;
}

/**
 * Bir pazaryeri ortağı için nihai affiliate yönlendirme URL'sini üretir.
 * - Amazon.com.tr: doğrulanmış `amazonAsin` varsa doğrudan `/dp/{ASIN}?tag=...`, yoksa `https://www.amazon.com.tr/s?k=...&i=stripbooks&tag=...`
 * - Trendyol / Hepsiburada: `{url}` deeplink şablonu, `?param=deger` sorgu eklentisi veya sabit koleksiyon/mağaza linki (`ty.gl/...`, `app.hb.biz/...`)
 */
export function buildPartnerTargetUrl(
  partner: Pick<AffiliatePartnerConfig, "searchTemplate" | "tagParam" | "trackingTag" | "affiliateTemplate"> & {
    slug?: string;
    homepage?: string;
  },
  query: string,
  options?: { amazonAsin?: string | null },
): string | null {
  if (options?.amazonAsin && partner.slug === "amazon-tr" && partner.homepage) {
    const direct = buildAmazonProductUrl(
      {
        homepage: partner.homepage,
        tagParam: partner.tagParam,
        trackingTag: partner.trackingTag,
        affiliateTemplate: partner.affiliateTemplate,
      },
      options.amazonAsin,
    );
    if (direct) return direct;
  }

  const cleanQuery = query.trim();
  if (!cleanQuery) return null;

  const encodedQuery = encodeURIComponent(cleanQuery);
  const rawSearch = partner.searchTemplate.replaceAll("{query}", encodedQuery);
  let baseUrl: string;
  try {
    const parsed = new URL(rawSearch);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const tagParam = partner.tagParam?.trim();
    const trackingTag = partner.trackingTag?.trim();
    if (tagParam && trackingTag) {
      parsed.searchParams.set(tagParam, trackingTag);
    }
    baseUrl = parsed.href;
  } catch {
    return null;
  }

  const tpl = partner.affiliateTemplate?.trim();
  if (!tpl) return baseUrl;

  if (tpl.startsWith("?") || tpl.includes("{url}") || tpl.includes("{raw_url}")) {
    const withQuery = tpl.includes("{query}") ? tpl.replaceAll("{query}", encodedQuery) : tpl;
    return affiliateUrl(baseUrl, withQuery);
  }

  if (tpl.includes("{query}")) {
    const candidate = tpl.replaceAll("{query}", encodedQuery);
    return /^https?:\/\//i.test(candidate) ? candidate : null;
  }

  // Sabit koleksiyon / influencer linki (ör. https://ty.gl/... veya https://app.hb.biz/...)
  try {
    const fixed = new URL(tpl);
    return fixed.protocol === "https:" || fixed.protocol === "http:" ? fixed.href : null;
  } catch {
    return null;
  }
}

export function hasConfiguredAffiliate(
  partner: Pick<AffiliatePartnerConfig, "trackingTag" | "affiliateTemplate">,
): boolean {
  return Boolean(partner.trackingTag?.trim() || partner.affiliateTemplate?.trim());
}
