import { sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import { partnerClickEvents } from "@/db/schema";
import { allow, clientIp } from "@/lib/auth";

/**
 * Doğrudan hedefe giden ortaklık linkleri (ör. maskelenmeyen Amazon.com.tr linki) için
 * anonim tıklama sayacı. Kişisel veri veya IP saklamaz.
 */
export async function POST(req: Request) {
  const ip = await clientIp();
  if (!allow(`pclick:${ip}`, 60, 10)) return new Response(null, { status: 429 });

  let body: { slug?: unknown; volumeId?: unknown; seriesId?: unknown; source?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return new Response(null, { status: 400 });
  }

  const slug = typeof body.slug === "string" ? body.slug.trim() : "";
  if (!/^[a-z0-9-]{2,40}$/.test(slug)) return new Response(null, { status: 400 });

  const [partner] = await rows<{ id: number }>(sql`SELECT id FROM affiliate_partners WHERE slug = ${slug} AND active LIMIT 1`);
  if (!partner) return new Response(null, { status: 404 });

  const volumeId =
    typeof body.volumeId === "number" && Number.isInteger(body.volumeId) && body.volumeId > 0 && body.volumeId < 2 ** 31
      ? body.volumeId
      : null;
  const seriesId =
    typeof body.seriesId === "number" && Number.isInteger(body.seriesId) && body.seriesId > 0 && body.seriesId < 2 ** 31
      ? body.seriesId
      : null;
  const source = body.source === "series" || body.source === "oop" ? body.source : "volume";

  try {
    await (await getDb()).insert(partnerClickEvents).values({
      partnerId: partner.id,
      volumeId,
      seriesId,
      source,
    });
  } catch (e) {
    console.error("Ortaklık tıklama kaydı başarısız", e);
  }

  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
