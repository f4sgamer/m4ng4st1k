import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { SHOW_SECONDHAND, SITE_URL } from "@/lib/config";

export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);


/** Google Merchant Center / Shopping için ikinci el ürün akışı (RSS 2.0 + g: alanları). */
export async function GET() {
  if (!SHOW_SECONDHAND) return new Response("Not found", { status: 404 });
  const items = await rows<{ id: number; slug: string; title: string; description: string; price: number; condition: string; photo: string | null; cover: string | null; isbn: string | null; publisher: string | null; seriesTitle: string | null }>(sql`
    SELECT m.id, m.slug, m.title, m.description, m.price, m.condition, m.photos[1] AS photo,
      coalesce('/kapak/' || v.cover_file, v.cover_url) AS cover, v.isbn, p.name AS publisher, se.title AS "seriesTitle"
    FROM market_listings m
    LEFT JOIN market_sellers ms ON ms.user_id = m.seller_id
    LEFT JOIN volumes v ON v.id = m.volume_id
    LEFT JOIN series se ON se.id = m.series_id
    LEFT JOIN publishers p ON p.id = se.publisher_id
    WHERE m.status = 'active' AND NOT m.flagged AND (ms.vacation_until IS NULL OR ms.vacation_until <= now())
    ORDER BY m.bumped_at DESC LIMIT 5000`);
  const abs = (u: string | null) => (!u ? null : u.startsWith("http") ? u : `${SITE_URL}${u}`);
  const body = items.map((x) => {
    const img = abs(x.photo) ?? abs(x.cover);
    return `<item>
<g:id>MS-${x.id}</g:id>
<title>${esc(x.title)}</title>
<description>${esc(x.description.slice(0, 4900))}</description>
<link>${SITE_URL}/ikinci-el/${esc(x.slug)}</link>
${img ? `<g:image_link>${esc(img)}</g:image_link>` : ""}
<g:price>${(x.price / 100).toFixed(2)} TRY</g:price>
<g:condition>used</g:condition>
<g:availability>in_stock</g:availability>
<g:google_product_category>784</g:google_product_category>
${x.isbn ? `<g:gtin>${esc(x.isbn)}</g:gtin>` : "<g:identifier_exists>no</g:identifier_exists>"}
${x.publisher ? `<g:brand>${esc(x.publisher)}</g:brand>` : ""}
${x.seriesTitle ? `<g:product_type>Manga &gt; ${esc(x.seriesTitle)}</g:product_type>` : ""}
</item>`;
  }).join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>Mangastik İkinci El Manga Pazarı</title>
<link>${SITE_URL}/ikinci-el</link>
<description>Mangastik'te satılık ikinci el manga ilanları</description>
${body}
</channel>
</rss>`;
  return new Response(xml, { headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=900" } });
}
