import { allow, currentUser } from "@/lib/auth";
import { applyOp, parseOp } from "@/lib/mine";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  // Başka siteden gelen istek kabul edilmez.
  const origin = req.headers.get("origin");
  if (!origin || URL.parse(origin)?.host !== req.headers.get("host") || !req.headers.get("content-type")?.startsWith("application/json")) return json({ error: "Geçersiz istek." }, 403);
  const u = await currentUser();
  if (!u) return json({ error: "Oturumun kapanmış. Yeniden giriş yap." }, 401);
  if (!allow(`ben:${u.id}`, 240, 5)) return json({ error: "Çok hızlı gidiyorsun, birazdan tekrar dene." }, 429);
  const op = parseOp(await req.json().catch(() => null));
  if (!op) return json({ error: "Geçersiz istek." }, 400);
  const error = await applyOp(u.id, op);
  return error ? json({ error }, 422) : json({ ok: true });
}
