import { json, sameOrigin } from "@/lib/api";
import { allow, currentUser } from "@/lib/auth";
import { markRead, parseTarget, setMuted } from "@/lib/chat";
import { typing } from "@/lib/chat-bus";
import { postingProblem } from "@/lib/community";

/** { yaziyor: true } | { okundu: <mesaj id> } | { sessiz: true|false } */
export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  if (!sameOrigin(req)) return json({ error: "Geçersiz istek." }, 403);
  const t = parseTarget((await params).key);
  const u = await currentUser();
  if (!t || !u) return json({ ok: false }, u ? 404 : 401);
  if (!allow(`sohbet-durum:${u.id}`, 400, 5)) return json({ ok: false }, 429);
  const b = (await req.json().catch(() => null)) as { yaziyor?: unknown; okundu?: unknown; sessiz?: unknown } | null;
  if (b?.yaziyor === true) {
    if (u.handle && !postingProblem(u)) typing(t.key, u.handle);
  } else if (t.kind === "t" && typeof b?.okundu === "number" && Number.isInteger(b.okundu) && b.okundu >= 0 && b.okundu < 2_147_483_647) {
    await markRead(u.id, t.id, b.okundu);
  } else if (t.kind === "t" && typeof b?.sessiz === "boolean") await setMuted(u.id, t.id, b.sessiz);
  else return json({ ok: false }, 400);
  return json({ ok: true });
}
