import { json, sameOrigin } from "@/lib/api";
import { currentUser, type User } from "@/lib/auth";
import { deleteMsg, editMsg, react } from "@/lib/chat";

type Ctx = { params: Promise<{ id: string }> };

async function start(req: Request, { params }: Ctx): Promise<{ u: User; id: number } | Response> {
  if (!sameOrigin(req)) return json({ error: "Geçersiz istek." }, 403);
  const u = await currentUser();
  if (!u) return json({ error: "Bunun için giriş yapmalısın." }, 401);
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0 || id >= 2_147_483_647) return json({ error: "Mesaj bulunamadı." }, 404);
  return { u, id };
}
const reply = (r: { ok: true } | { error: string; status?: number }) => ("error" in r ? json({ error: r.error }, r.status ?? 400) : json(r));

/** Tepki ver/kaldır ya da ankette oy kullan: { emoji, on } */
export async function POST(req: Request, ctx: Ctx) {
  const s = await start(req, ctx);
  if (s instanceof Response) return s;
  const b = (await req.json().catch(() => null)) as { emoji?: unknown; on?: unknown } | null;
  return reply(await react(s.u, s.id, b?.emoji, b?.on !== false));
}

export async function PATCH(req: Request, ctx: Ctx) {
  const s = await start(req, ctx);
  if (s instanceof Response) return s;
  const b = (await req.json().catch(() => null)) as { body?: unknown } | null;
  return reply(await editMsg(s.u, s.id, b?.body));
}

export async function DELETE(req: Request, ctx: Ctx) {
  const s = await start(req, ctx);
  return s instanceof Response ? s : reply(await deleteMsg(s.u, s.id));
}
