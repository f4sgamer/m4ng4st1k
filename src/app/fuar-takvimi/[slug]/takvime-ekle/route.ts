import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { SITE_URL } from "@/lib/config";
import { fairIcs, type Fair } from "@/lib/fairs";

/** Fuarı telefon / bilgisayar takvimine eklemek için .ics dosyası. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return new Response("Bulunamadı", { status: 404 });
  const [f] = await rows<Fair>(sql`
    SELECT id, slug, name, kind, city, venue, address, start_date::text AS "startDate", end_date::text AS "endDate",
           note, organizer, website, source_name AS "sourceName", source_url AS "sourceUrl", verified, active
    FROM fairs WHERE slug = ${slug} AND active LIMIT 1`);
  const ics = f ? fairIcs(f, SITE_URL) : null;
  if (!ics) return new Response("Bulunamadı", { status: 404 });
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug}.ics"`,
      "Cache-Control": "public, max-age=3600",
    },
  });
}
