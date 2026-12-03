import { sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import { newsClickEvents } from "@/db/schema";
import { NEWS_PARTNER_QUERY } from "@/lib/config";

function buildOutboundNewsUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (NEWS_PARTNER_QUERY) {
      const extra = new URLSearchParams(NEWS_PARTNER_QUERY);
      extra.forEach((val, key) => {
        if (!u.searchParams.has(key)) u.searchParams.set(key, val);
      });
    }
    return u.href;
  } catch {
    return null;
  }
}

/**
 * Haber kaynağı yönlendirmesi: tıklamayı anonim olarak kaydeder,
 * iş ortağı / yönlendirme takip parametrelerini ekleyip kaynağa yönlendirir.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) return new Response("Bulunamadı", { status: 404 });

  const [item] = await rows<{ id: number; url: string }>(
    sql`SELECT id, url FROM news_items WHERE id = ${Number(id)} AND language = 'tr' LIMIT 1`,
  );
  const target = item && buildOutboundNewsUrl(item.url);
  if (!target) return new Response("Bulunamadı", { status: 404 });

  try {
    await (await getDb()).insert(newsClickEvents).values({ newsId: item.id });
  } catch (e) {
    console.error("Haber tıklaması kaydedilemedi", e);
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
