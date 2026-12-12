import { headers } from "next/headers";
import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { allow } from "@/lib/auth";
import { cleanPath, cleanReferrer, deviceOf, isBot, istanbulDay, visitorId } from "@/lib/visits";

const SECRET = process.env.ANALYTICS_SALT || process.env.DATABASE_URL || "mangastik-yerel";

/** Anonim sayfa görüntüleme sayacı. IP, çerez veya kişisel veri saklamaz. */
export async function POST(req: Request) {
  const h = await headers();
  const ua = h.get("user-agent") ?? "";
  const done = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  if (isBot(ua)) return done;

  const ip = h.get("cf-connecting-ip") ?? h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  if (!allow(`visit:${ip || ua}`, 120, 10)) return done;

  let body: { p?: unknown; r?: unknown };
  try {
    body = JSON.parse(await req.text()) as typeof body;
  } catch {
    return new Response(null, { status: 400 });
  }
  const path = cleanPath(body.p);
  if (!path) return done;
  const referrer = cleanReferrer(body.r, h.get("host"));
  const visitor = visitorId(ip, ua, istanbulDay(), SECRET);

  try {
    const db = await getDb();
    await db.execute(sql`INSERT INTO page_views (path, referrer, visitor, device)
      VALUES (${path}, ${referrer}, ${visitor}, ${deviceOf(ua)})`);
    // Ara sıra 400 günden eski kayıtları temizle.
    if (Math.random() < 0.001) await db.execute(sql`DELETE FROM page_views WHERE created_at < now() - interval '400 days'`);
  } catch (e) {
    console.error("Ziyaret kaydı başarısız", e);
  }
  return done;
}
