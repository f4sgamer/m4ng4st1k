import type { MetadataRoute } from "next";
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { listPublishers } from "@/db/queries";
import { DEMO, SHOW_SECONDHAND, SITE_URL } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (DEMO) return [];
  const [v, s, p, mk, nw] = await Promise.all([
    rows<{ slug: string }>(sql`
      SELECT v.slug FROM volumes v JOIN series s ON s.id = v.series_id JOIN publishers p ON p.id = s.publisher_id AND p.allowed WHERE EXISTS (SELECT 1 FROM listings x WHERE x.volume_id = v.id) ORDER BY v.id LIMIT 38000`),
    rows<{ slug: string }>(sql`SELECT s.slug FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed WHERE EXISTS (SELECT 1 FROM volumes v JOIN listings x ON x.volume_id = v.id WHERE v.series_id = s.id) ORDER BY s.id`),
    listPublishers(),
    SHOW_SECONDHAND
      ? rows<{ slug: string }>(sql`SELECT slug FROM market_listings WHERE status = 'active' ORDER BY created_at DESC LIMIT 5000`)
      : Promise.resolve([]),
    rows<{ slug: string }>(sql`SELECT slug FROM news_items WHERE language = 'tr' ORDER BY published_at DESC LIMIT 2000`),
  ]);
  return [
    { url: `${SITE_URL}/`, changeFrequency: "daily" },
    { url: `${SITE_URL}/manga`, changeFrequency: "daily" },
    ...(SHOW_SECONDHAND
      ? [
          { url: `${SITE_URL}/ikinci-el`, changeFrequency: "hourly" as const },
          { url: `${SITE_URL}/ikinci-el/komisyonlar`, changeFrequency: "weekly" as const },
        ]
      : []),
    { url: `${SITE_URL}/haberler`, changeFrequency: "hourly" },
    { url: `${SITE_URL}/kesfet`, changeFrequency: "daily" },
    { url: `${SITE_URL}/oneri-asistani`, changeFrequency: "weekly" },
    { url: `${SITE_URL}/takvim`, changeFrequency: "daily" },
    { url: `${SITE_URL}/tara`, changeFrequency: "weekly" },
    { url: `${SITE_URL}/ara`, changeFrequency: "daily" },
    { url: `${SITE_URL}/yayinevi`, changeFrequency: "daily" },
    ...p.map((x) => ({ url: `${SITE_URL}/yayinevi/${x.slug}`, changeFrequency: "daily" as const })),
    ...s.map((x) => ({ url: `${SITE_URL}/seri/${x.slug}`, changeFrequency: "daily" as const })),
    ...v.map((x) => ({ url: `${SITE_URL}/manga/${x.slug}`, changeFrequency: "daily" as const })),
    ...mk.map((x) => ({ url: `${SITE_URL}/ikinci-el/${x.slug}`, changeFrequency: "daily" as const })),
    ...nw.map((x) => ({ url: `${SITE_URL}/haberler/${x.slug}`, changeFrequency: "weekly" as const })),
  ];
}

