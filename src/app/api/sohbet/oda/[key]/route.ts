import { after } from "next/server";
import { json, sameOrigin } from "@/lib/api";
import { allow, clientIp, currentUser } from "@/lib/auth";
import { changed, latest, older, parseTarget, sendMsg, targetState } from "@/lib/chat";
import { parseMedia } from "@/lib/chat-shared";
import { cleanSpoiler } from "@/lib/community-shared";

type Ctx = { params: Promise<{ key: string }> };
const num = (v: string | null) => (v && /^\d{1,16}$/.test(v) ? Number(v) : 0);
const dbId = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 && v < 2_147_483_647 ? v : null);

/** ?sonra=<zaman> değişenler · ?once=<id>[&kadar=<id>] eskiler · parametresiz: en yeniler */
export async function GET(req: Request, { params }: Ctx) {
  const t = parseTarget((await params).key);
  if (!t) return json({ error: "Sohbet bulunamadı." }, 404);
  if (!allow(`sohbet-oku:${await clientIp()}`, 900, 5)) return json({ error: "Çok sık istek." }, 429);
  const u = await currentUser();
  const s = await targetState(t, u?.role === "admin");
  if (!s) return json({ error: "Sohbet bulunamadı." }, 404);
  const p = new URL(req.url).searchParams;
  const since = num(p.get("sonra")), before = dbId(num(p.get("once"))), until = dbId(num(p.get("kadar")));
  const viewer = u?.id ?? null;
  const page = since ? await changed(t, viewer, s.seriesId, since) : before ? await older(t, viewer, s.seriesId, before, until) : await latest(t, viewer, s.seriesId);
  return json({ ...page, locked: s.locked });
}

export async function POST(req: Request, { params }: Ctx) {
  if (!sameOrigin(req)) return json({ error: "Geçersiz istek." }, 403);
  const t = parseTarget((await params).key);
  const u = await currentUser();
  if (!u) return json({ error: "Oturumun kapanmış. Yeniden giriş yap." }, 401);
  const s = t && (await targetState(t, u.role === "admin"));
  if (!t || !s) return json({ error: "Sohbet bulunamadı." }, 404);
  const raw = await req.text();
  if (raw.length > 20_000) return json({ error: "Mesaj çok uzun." }, 413);
  let b: Record<string, unknown>;
  try { b = JSON.parse(raw); } catch { return json({ error: "Geçersiz istek." }, 400); }
  const media = parseMedia(b?.media);
  if (!media) return json({ error: "Ek geçersiz." }, 400);
  const r = await sendMsg(u, t, s, {
    body: b.body, spoiler: cleanSpoiler(b.spoiler), replyTo: dbId(b.replyTo), media,
    nonce: typeof b.nonce === "string" && /^[\w-]{8,40}$/.test(b.nonce) ? b.nonce : null,
  });
  if ("error" in r) return json({ error: r.error }, r.status ?? 400);
  after(r.fanout);
  const page = await changed(t, u.id, s.seriesId, Date.now() - 1000);
  return json({ id: r.id, items: page.items });
}
