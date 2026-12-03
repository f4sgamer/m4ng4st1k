import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import {
  buildMangaSearchQuery,
  buildPartnerTargetUrl,
  hasConfiguredAffiliate,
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
 * - directLink = false (Trendyol / Hepsiburada): `/pazaryeri-git/[slug]?cilt=...` üstünden sayım yapılıp yönlendirilir.
 */
export async function marketplaceLinksForVolume(v: {
  id: number;
  seriesTitle: string;
  number: number;
  label: string | null;
  outOfStock?: boolean;
}): Promise<MarketplaceLink[]> {
  const partners = await activeAffiliatePartners();
  const query = buildMangaSearchQuery({
    seriesTitle: v.seriesTitle,
    number: v.number,
    label: v.label,
  });
  const source: MarketplaceLink["source"] = v.outOfStock ? "oop" : "volume";

  const out: MarketplaceLink[] = [];
  for (const p of partners) {
    const target = buildPartnerTargetUrl(p, query);
    if (!target) continue;
    const href = p.directLink
      ? target
      : `/pazaryeri-git/${encodeURIComponent(p.slug)}?cilt=${v.id}${v.outOfStock ? "&kaynak=oop" : ""}`;
    out.push({
      slug: p.slug,
      name: p.name,
      badge: p.badge || "Güncel fiyatı gör",
      href,
      directLink: p.directLink,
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
