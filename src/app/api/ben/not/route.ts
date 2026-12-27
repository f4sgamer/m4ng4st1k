import { allow, currentUser } from "@/lib/auth";
import { getBookNote, getPublicBookNote, saveBookNote } from "@/lib/notes";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const seriesId = Number(sp.get("seriesId"));
  const handle = sp.get("handle")?.trim();
  if (!Number.isInteger(seriesId) || seriesId <= 0 || seriesId >= 2 ** 31) return json({ error: "Geçersiz seri." }, 400);

  if (handle) {
    const pub = await getPublicBookNote(handle, seriesId);
    return pub ? json(pub) : json({ error: "Bulunamadı." }, 404);
  }
  const u = await currentUser();
  if (!u) return json({ error: "Giriş gerekli." }, 401);
  return json(await getBookNote(u.id, seriesId));
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin || URL.parse(origin)?.host !== req.headers.get("host") || !req.headers.get("content-type")?.startsWith("application/json")) {
    return json({ error: "Geçersiz istek." }, 403);
  }
  const u = await currentUser();
  if (!u) return json({ error: "Oturumun kapanmış. Yeniden giriş yap." }, 401);
  if (!allow(`not:${u.id}`, 120, 5)) return json({ error: "Çok sık kaydediyorsun, birkaç saniye bekle." }, 429);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const seriesId = Number(body?.seriesId);
  if (!Number.isInteger(seriesId) || seriesId <= 0 || seriesId >= 2 ** 31) return json({ error: "Geçersiz seri." }, 400);

  const saved = await saveBookNote(u.id, seriesId, body);
  if (!saved) return json({ error: "Not kaydedilemedi. Öğe sayısı veya görsel boyutu sınırı aşılmış olabilir." }, 422);
  return json({ ok: true, note: saved });
}
