import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { rows } from "@/db/client";
import { allow, currentUser } from "@/lib/auth";
import { sanitizeShelfPrefs } from "@/lib/shelf-prefs";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Kişisel kitaplık görünüm tercihlerini kaydeder (tema, diziliş, vitrin, yıllık hedef). */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin || URL.parse(origin)?.host !== req.headers.get("host") || !req.headers.get("content-type")?.startsWith("application/json")) {
    return json({ error: "Geçersiz istek." }, 403);
  }
  const u = await currentUser();
  if (!u) return json({ error: "Oturumun kapanmış. Yeniden giriş yap." }, 401);
  if (!allow(`raf:${u.id}`, 60, 5)) return json({ error: "Çok sık kaydediyorsun, birkaç saniye bekle." }, 429);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ error: "Geçersiz istek." }, 400);
  const prefs = sanitizeShelfPrefs(body);
  await rows(sql`UPDATE users SET shelf_prefs = ${JSON.stringify(prefs)}::jsonb WHERE id = ${u.id}`);
  if (u.handle) revalidatePath(`/raf/${u.handle}`);
  return json({ ok: true, prefs });
}
