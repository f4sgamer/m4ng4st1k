import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import {
  buildMangaSearchQuery,
  buildPartnerTargetUrl,
  extractAmazonAsin,
  hasConfiguredAffiliate,
  isAmznShortUrl,
  normalizeAmazonAsin,
  type AffiliatePartnerConfig,
  type MarketplaceLink,
} from "./affiliate";

function applyEnvFallback(p: AffiliatePartnerConfig): AffiliatePartnerConfig {
  if (p.slug === "amazon-tr" && !p.trackingTag && process.env.AMAZON_TR_TAG?.trim()) {
    return { ...p, trackingTag: process.env.AMAZON_TR_TAG.trim() };
  }
  if (p.slug === "trendyol" && !p.affiliateTemplate && process.env.TRENDYOL_AFFILIATE_TPL?.trim()) {
    return { ...p, affiliateTemplate: process.env.TRENDYOL_AFFILIATE_TPL.trim() };
  }
  if (p.slug === "hepsiburada" && !p.affiliateTemplate && process.env.HEPSIBURADA_AFFILIATE_TPL?.trim()) {
    return { ...p, affiliateTemplate: process.env.HEPSIBURADA_AFFILIATE_TPL.trim() };
  }
  return p;
}

/**
 * Resmi `https://amzn.to/...` kısa bağlantısının yönlendirme başlığını (Location) okuyarak
 * Amazon.com.tr ürün ASIN'ini çıkarır. Amazon ürün sayfasını indirmez; yalnızca `amzn.to`
 * yönlendirme başlığını kontrol eder.
 */
export async function resolveAmznShortUrl(shortUrl: string): Promise<string | null> {
  if (!isAmznShortUrl(shortUrl)) return null;
  const check = async (method: "HEAD" | "GET") => {
    const res = await fetch(shortUrl.trim(), {
      method,
      redirect: "manual",
      headers: { "User-Agent": "MangastikBot/1.0 (+https://mangastik.com)" },
      signal: AbortSignal.timeout(6000),
    });
    const loc = res.headers.get("location");
    res.body?.cancel().catch(() => {});
    if (!loc) return null;
    return extractAmazonAsin(loc);
  };
  try {
    const fromHead = await check("HEAD");
    if (fromHead) return fromHead;
    return await check("GET");
  } catch {
    return null;
  }
}

/** Aktif pazaryeri satış ortaklarını (Amazon.com.tr, Trendyol, Hepsiburada) getirir. */
export async function activeAffiliatePartners(): Promise<AffiliatePartnerConfig[]> {
  try {
    const list = await rows<AffiliatePartnerConfig>(sql`
      SELECT id, slug, name, homepage, search_template AS "searchTemplate",
             tag_param AS "tagParam", tracking_tag AS "trackingTag",
             affiliate_template AS "affiliateTemplate", badge,
             direct_link AS "directLink", active, sort_order AS "sortOrder"
      FROM affiliate_partners
      WHERE active
      ORDER BY sort_order, id
    `);
    return list.map(applyEnvFallback);
  } catch {
    return [];
  }
}

export async function getAffiliatePartnerBySlug(slug: string): Promise<AffiliatePartnerConfig | null> {
  const [row] = await rows<AffiliatePartnerConfig>(sql`
    SELECT id, slug, name, homepage, search_template AS "searchTemplate",
           tag_param AS "tagParam", tracking_tag AS "trackingTag",
           affiliate_template AS "affiliateTemplate", badge,
           direct_link AS "directLink", active, sort_order AS "sortOrder"
    FROM affiliate_partners
    WHERE slug = ${slug} AND active
    LIMIT 1
  `);
  return row ? applyEnvFallback(row) : null;
}

/**
 * Bir cilt sayfası için Amazon.com.tr, Trendyol ve Hepsiburada satış ortaklığı bağlantılarını üretir.
 * - directLink = true (Amazon TR): link maskelenmeden doğrudan amazon.com.tr'ye gider; tıklama beacon ile sayılır.
 * - Doğrulanmış `amazonAsin` varsa doğrudan `/dp/{ASIN}?tag=...` ürün sayfası açılır, yoksa temiz arama sayfası açılır.
 * - directLink = false (Trendyol / Hepsiburada): `/pazaryeri-git/[slug]?cilt=...` üstünden sayım yapılıp yönlendirilir.
 */
export async function marketplaceLinksForVolume(v: {
  id: number;
  seriesTitle: string;
  number: number;
  label: string | null;
  amazonAsin?: string | null;
  outOfStock?: boolean;
}): Promise<MarketplaceLink[]> {
  const partners = await activeAffiliatePartners();
  const query = buildMangaSearchQuery({
    seriesTitle: v.seriesTitle,
    number: v.number,
    label: v.label,
  });
  const source: MarketplaceLink["source"] = v.outOfStock ? "oop" : "volume";
  const validAsin = normalizeAmazonAsin(v.amazonAsin);

  const out: MarketplaceLink[] = [];
  for (const p of partners) {
    const isDirectAmazonProduct = p.slug === "amazon-tr" && Boolean(validAsin);
    const target = buildPartnerTargetUrl(p, query, { amazonAsin: validAsin });
    if (!target) continue;
    const href = p.directLink
      ? target
      : `/pazaryeri-git/${encodeURIComponent(p.slug)}?cilt=${v.id}${v.outOfStock ? "&kaynak=oop" : ""}`;
    out.push({
      slug: p.slug,
      name: p.name,
      badge: isDirectAmazonProduct ? "Doğrudan ürün sayfası · Prime" : p.badge || "Güncel fiyatı gör",
      href,
      directLink: p.directLink,
      directProduct: isDirectAmazonProduct,
      configured: hasConfiguredAffiliate(p),
      volumeId: v.id,
      source,
    });
  }
  return out;
}

/** Bir seri sayfası için pazaryeri (set / tüm ciltler) ortaklık bağlantılarını üretir. */
export async function marketplaceLinksForSeries(s: {
  id: number;
  title: string;
}): Promise<MarketplaceLink[]> {
  const partners = await activeAffiliatePartners();
  const query = buildMangaSearchQuery({ seriesTitle: s.title });

  const out: MarketplaceLink[] = [];
  for (const p of partners) {
    const target = buildPartnerTargetUrl(p, query);
    if (!target) continue;
    const href = p.directLink
      ? target
      : `/pazaryeri-git/${encodeURIComponent(p.slug)}?seri=${s.id}`;
    out.push({
      slug: p.slug,
      name: p.name,
      badge: p.badge || "Set ve ciltleri gör",
      href,
      directLink: p.directLink,
      configured: hasConfiguredAffiliate(p),
      seriesId: s.id,
      source: "series",
    });
  }
  return out;
}
