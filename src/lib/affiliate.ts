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
  /** Ortaklık kodu / şablonu tanımlı mı? */
  configured: boolean;
  volumeId?: number;
  seriesId?: number;
  source: "volume" | "series" | "oop";
};

/**
 * Pazaryeri araması için temiz ve isabetli Türkçe manga sorgusu üretir.
 * Örn: ("Berserk", 1, null) → "Berserk 1 manga"
 *      ("Death Note", 0, null) → "Death Note manga"
 */
export function buildMangaSearchQuery(input: {
  seriesTitle: string;
  number?: number | null;
  label?: string | null;
}): string {
  const title = input.seriesTitle.replace(/\s+/g, " ").trim();
  const volPart = input.label?.trim() || (input.number && input.number > 0 ? String(input.number) : "");
  const parts = [title];
  if (volPart) parts.push(volPart);
  if (!/\bmanga\b/i.test(fold(title))) parts.push("manga");
  return parts.join(" ").trim();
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

/**
 * Bir pazaryeri ortağı için nihai affiliate yönlendirme URL'sini üretir.
 * - Amazon.com.tr: `tag` parametresini doğrudan arama URL'sine ekler (`https://www.amazon.com.tr/s?k=...&i=stripbooks&tag=...`)
 * - Trendyol / Hepsiburada: `{url}` deeplink şablonu, `?param=deger` sorgu eklentisi veya sabit koleksiyon/mağaza linki (`ty.gl/...`, `app.hb.biz/...`)
 */
export function buildPartnerTargetUrl(
  partner: Pick<AffiliatePartnerConfig, "searchTemplate" | "tagParam" | "trackingTag" | "affiliateTemplate">,
  query: string,
): string | null {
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
