import { sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import { clickEvents } from "@/db/schema";
import { affiliateUrl } from "@/lib/pricing";

/** Tıklamayı kaydeder, mağazaya yönlendirir. Hedef yalnızca veritabanından gelir. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) return new Response("Bulunamadı", { status: 404 });
  const [l] = await rows<{ id: number; url: string; price: number; tpl: string | null }>(sql`
    SELECT l.id, l.url, l.price, st.affiliate_template AS tpl
    FROM listings l JOIN stores st ON st.id = l.store_id
    WHERE l.id = ${Number(id)} AND st.active AND l.match_status IN ('auto','approved')`);
  const target = l && affiliateUrl(l.url, l.tpl);
  if (!target) return new Response("Bulunamadı", { status: 404 });
  try {
    await (await getDb()).insert(clickEvents).values({ listingId: l.id, price: l.price });
  } catch (e) {
    console.error("Tıklama kaydedilemedi", e); // Kayıt hatası kullanıcıyı durdurmasın.
  }
  return new Response(null, { status: 302, headers: { Location: target, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
