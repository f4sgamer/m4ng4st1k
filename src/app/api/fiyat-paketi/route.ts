import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { ACTIVE } from "@/db/queries";
import { allow, clientIp } from "@/lib/auth";
import { buildPricePack, type PackRow } from "@/lib/offline-prices";

/**
 * Çevrimdışı fiyat paketi: kitapçıda/fuarda internet yokken barkod taramasının çalışması için
 * ISBN'li tüm ciltlerin mağaza fiyatları tek, sıkıştırılmış bir listede.
 */
export async function GET() {
  if (!allow(`fiyat-paketi:${await clientIp()}`, 20, 60)) {
    return Response.json({ error: "Çok sık istek." }, { status: 429, headers: { "Cache-Control": "no-store" } });
  }
  const data = await rows<PackRow>(sql`
    SELECT v.id, v.slug, s.title AS series, v.number, v.label, p.name AS publisher, v.isbn,
      coalesce((SELECT json_agg(DISTINCT lx.isbn) FROM listings lx WHERE lx.volume_id = v.id AND lx.isbn IS NOT NULL AND lx.isbn <> coalesce(v.isbn, '')), '[]'::json) AS "altIsbns",
      coalesce((SELECT json_agg(json_build_object(
          'store', st.name, 'price', l.price, 'inStock', l.in_stock,
          'listingShipping', l.shipping_fee, 'storeShipping', st.shipping_fee, 'freeThreshold', st.free_shipping_threshold))
        FROM listings l JOIN stores st ON st.id = l.store_id WHERE l.volume_id = v.id AND ${ACTIVE}), '[]'::json) AS offers
    FROM volumes v
    JOIN series s ON s.id = v.series_id
    JOIN publishers p ON p.id = s.publisher_id AND p.allowed
    WHERE (v.isbn IS NOT NULL OR EXISTS (SELECT 1 FROM listings lx WHERE lx.volume_id = v.id AND lx.isbn IS NOT NULL))
      AND EXISTS (SELECT 1 FROM listings l JOIN stores st ON st.id = l.store_id WHERE l.volume_id = v.id AND ${ACTIVE})
    ORDER BY s.title, v.number, v.id`);

  return Response.json(buildPricePack(data, new Date()), {
    headers: { "Cache-Control": "public, max-age=900", "X-Robots-Tag": "noindex" },
  });
}
