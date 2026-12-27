import type { MetadataRoute } from "next";
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { COVER, listGenres, listPublishers } from "@/db/queries";
import { cachedDiscoverCatalog } from "@/db/cached";
import { genreGuide, keywordIndexable, MIN_SERIES, publisherGuide } from "@/lib/index-policy";
import { DEMO, SHOW_SECONDHAND, SITE_URL } from "@/lib/config";
import { slugCity } from "@/lib/market-shared";
import { LANDING_PAGES } from "@/lib/landing";
import { SEO_KEYWORDS } from "@/lib/seo-keywords";

export const dynamic = "force-dynamic";

const abs = (u: string | null) => (u ? (u.startsWith("http") ? u : `${SITE_URL}${u}`) : null);
const date = (d: string | Date | null | undefined) => (d ? new Date(d) : undefined);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (DEMO) return [];
  // lastmod: cildin son fiyat/stok değişimi (price_history yalnızca değişimde yazılır) — arama motorları
  // gerçekten güncellenen sayfaları öncelikli tarasın.
  const [v, s, p, g, mk, nw, mh, catalog] = await Promise.all([
    rows<{ slug: string; lm: string | null; cover: string | null }>(sql`
      SELECT v.slug, ${COVER} AS cover,
             greatest(v.created_at, (SELECT max(ph.recorded_at) FROM listings x JOIN price_history ph ON ph.listing_id = x.id WHERE x.volume_id = v.id)) AS lm
      FROM volumes v JOIN series s ON s.id = v.series_id JOIN publishers p ON p.id = s.publisher_id AND p.allowed
      WHERE EXISTS (SELECT 1 FROM listings x WHERE x.volume_id = v.id) ORDER BY s.popularity DESC, v.id LIMIT 45000`),
    rows<{ slug: string; lm: string | null; cover: string | null }>(sql`
      SELECT s.slug,
             max(greatest(v.created_at, (SELECT max(ph.recorded_at) FROM listings x JOIN price_history ph ON ph.listing_id = x.id WHERE x.volume_id = v.id))) AS lm,
             (array_agg(${COVER} ORDER BY v.number) FILTER (WHERE ${COVER} IS NOT NULL))[1] AS cover
      FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed
      JOIN volumes v ON v.series_id = s.id AND EXISTS (SELECT 1 FROM listings x WHERE x.volume_id = v.id)
      GROUP BY s.id ORDER BY s.popularity DESC, s.id`),
    listPublishers(),
    listGenres(),
    SHOW_SECONDHAND
      ? rows<{ slug: string; lm: string | null }>(sql`SELECT slug, bumped_at AS lm FROM market_listings WHERE status = 'active' AND NOT flagged ORDER BY bumped_at DESC LIMIT 5000`)
      : Promise.resolve([]),
    rows<{ slug: string; lm: string | null }>(sql`SELECT slug, published_at AS lm FROM news_items WHERE language = 'tr' ORDER BY published_at DESC LIMIT 2000`),
    // İkinci el seri / şehir / satıcı sayfaları (yalnızca aktif ilanı olanlar)
    SHOW_SECONDHAND
      ? rows<{ kind: string; key: string; lm: string | null }>(sql`
          SELECT 'seri' AS kind, se.slug AS key, max(m.bumped_at) AS lm FROM market_listings m JOIN series se ON se.id = m.series_id
          WHERE m.status = 'active' AND NOT m.flagged GROUP BY se.slug
          UNION ALL
          SELECT 'sehir', m.city, max(m.bumped_at) FROM market_listings m WHERE m.status = 'active' AND NOT m.flagged GROUP BY m.city
          UNION ALL
          SELECT 'satici', coalesce(u.handle, u.id::text), max(m.bumped_at) FROM market_listings m JOIN users u ON u.id = m.seller_id
          WHERE m.status = 'active' AND NOT m.flagged GROUP BY u.handle, u.id`)
      : Promise.resolve([]),
    cachedDiscoverCatalog(),
  ]);
  const latest = s.reduce<string | null>((a, x) => (x.lm && (!a || x.lm > a) ? x.lm : a), null);
  const latestNews = nw[0]?.lm ?? null;
  const img = (c: string | null) => (abs(c) ? { images: [abs(c)!] } : {});
  return [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1, lastModified: date(latest) },
    { url: `${SITE_URL}/manga`, changeFrequency: "daily", priority: 0.9, lastModified: date(latest) },
    ...LANDING_PAGES.map((x) => ({ url: `${SITE_URL}${x.path}`, changeFrequency: "daily" as const, priority: 0.9, lastModified: date(latest) })),
    { url: `${SITE_URL}/manga-rehberi`, changeFrequency: "weekly", priority: 0.8 },
    ...SEO_KEYWORDS.filter((k) => k.kind.t !== "existing" && keywordIndexable(k, catalog)).map((k) => ({
      url: `${SITE_URL}/${k.slug}`,
      changeFrequency: (k.group === "Rehberler" ? "monthly" : "daily") as "monthly" | "daily",
      priority: k.group === "Fiyat ve satın alma" ? 0.9 : 0.8,
      lastModified: k.group === "Rehberler" ? undefined : date(latest),
    })),
    { url: `${SITE_URL}/tur`, changeFrequency: "weekly", priority: 0.7 },
    ...(SHOW_SECONDHAND
      ? [
          { url: `${SITE_URL}/ikinci-el`, changeFrequency: "hourly" as const },
          { url: `${SITE_URL}/ikinci-el/komisyonlar`, changeFrequency: "weekly" as const },
        ]
      : []),
    { url: `${SITE_URL}/haberler`, changeFrequency: "hourly", priority: 0.8, lastModified: date(latestNews) },
    { url: `${SITE_URL}/anime-fuarlari`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/haberler?kategori=fuar`, changeFrequency: "daily", priority: 0.6 },
    { url: `${SITE_URL}/hakkimizda`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/iletisim`, changeFrequency: "yearly", priority: 0.4 },
    { url: `${SITE_URL}/kullanim-kosullari`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/gizlilik`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/takvim`, changeFrequency: "daily", priority: 0.8, lastModified: date(latest) },
    { url: `${SITE_URL}/topluluk`, changeFrequency: "hourly", priority: 0.7 },
    { url: `${SITE_URL}/sohbet`, changeFrequency: "hourly", priority: 0.6 },
    { url: `${SITE_URL}/kesfet`, changeFrequency: "daily", priority: 0.7 },
    { url: `${SITE_URL}/oneri-asistani`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${SITE_URL}/yayinevi`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${SITE_URL}/tara`, changeFrequency: "monthly", priority: 0.4 },
    ...g.filter((x) => x.series >= MIN_SERIES && !genreGuide(x.slug)).map((x) => ({ url: `${SITE_URL}/tur/${x.slug}`, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...p.filter((x) => x.series >= MIN_SERIES && !publisherGuide(x.slug)).map((x) => ({ url: `${SITE_URL}/yayinevi/${x.slug}`, changeFrequency: "weekly" as const, priority: 0.6 })),
    ...s.map((x) => ({ url: `${SITE_URL}/seri/${x.slug}`, changeFrequency: "daily" as const, priority: 0.9, lastModified: date(x.lm), ...img(x.cover) })),
    ...v.map((x) => ({ url: `${SITE_URL}/manga/${x.slug}`, changeFrequency: "daily" as const, priority: 0.7, lastModified: date(x.lm), ...img(x.cover) })),
    ...mh.map((x) => ({
      url: `${SITE_URL}/ikinci-el/${x.kind}/${x.kind === "sehir" ? slugCity(x.key) : encodeURIComponent(x.key)}`,
      changeFrequency: "daily" as const,
      priority: x.kind === "seri" ? 0.6 : 0.4,
      lastModified: date(x.lm),
    })),
    ...mk.map((x) => ({ url: `${SITE_URL}/ikinci-el/${x.slug}`, changeFrequency: "daily" as const, priority: 0.4, lastModified: date(x.lm) })),
    ...nw.map((x) => ({ url: `${SITE_URL}/haberler/${x.slug}`, changeFrequency: "monthly" as const, priority: 0.5, lastModified: date(x.lm) })),
  ];
}
