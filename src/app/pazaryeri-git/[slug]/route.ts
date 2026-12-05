import { sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import { partnerClickEvents } from "@/db/schema";
import { buildMangaSearchQuery, buildPartnerTargetUrl } from "@/lib/affiliate";
import { getAffiliatePartnerBySlug } from "@/lib/affiliate-server";

/**
 * Pazaryeri ortaklık yönlendirmesi (Trendyol, Hepsiburada vb.).
 * Hedef URL yalnızca veritabanındaki cilt/seri kaydı ve yönetici şablonundan üretilir (açık yönlendirme riski yoktur).
 */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{2,40}$/.test(slug)) return new Response("Bulunamadı", { status: 404 });

  const partner = await getAffiliatePartnerBySlug(slug);
  if (!partner) return new Response("Bulunamadı", { status: 404 });

  const url = new URL(req.url);
  const ciltRaw = url.searchParams.get("cilt");
  const seriRaw = url.searchParams.get("seri");
  const kaynak = url.searchParams.get("kaynak") === "oop" ? "oop" : undefined;

  let query: string | null = null;
  let amazonAsin: string | null = null;
  let volumeId: number | null = null;
  let seriesId: number | null = null;
  let source: "volume" | "series" | "oop" = kaynak ?? "volume";

  if (ciltRaw && /^\d{1,9}$/.test(ciltRaw)) {
    const [v] = await rows<{
      id: number;
      seriesId: number;
      seriesTitle: string;
      number: number;
      label: string | null;
      amazonAsin: string | null;
    }>(sql`
      SELECT v.id, v.series_id AS "seriesId", s.title AS "seriesTitle", v.number, v.label, v.amazon_asin AS "amazonAsin"
      FROM volumes v JOIN series s ON s.id = v.series_id
      WHERE v.id = ${Number(ciltRaw)}
      LIMIT 1
    `);
    if (v) {
      volumeId = v.id;
      seriesId = v.seriesId;
      amazonAsin = v.amazonAsin;
      query = buildMangaSearchQuery({ seriesTitle: v.seriesTitle, number: v.number, label: v.label });
    }
  } else if (seriRaw && /^\d{1,9}$/.test(seriRaw)) {
    const [s] = await rows<{ id: number; title: string }>(sql`
      SELECT id, title FROM series WHERE id = ${Number(seriRaw)} LIMIT 1
    `);
    if (s) {
      seriesId = s.id;
      source = "series";
      query = buildMangaSearchQuery({ seriesTitle: s.title });
    }
  }

  if (!query) return new Response("Bulunamadı", { status: 404 });
  const target = buildPartnerTargetUrl(partner, query, { amazonAsin });
  if (!target) return new Response("Bulunamadı", { status: 404 });

  try {
    await (await getDb()).insert(partnerClickEvents).values({
      partnerId: partner.id,
      volumeId,
      seriesId,
      source,
    });
  } catch (e) {
    console.error("Pazaryeri tıklaması kaydedilemedi", e);
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: target,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
