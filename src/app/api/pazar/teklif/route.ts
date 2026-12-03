import { revalidatePath } from "next/cache";
import { allow, currentUser } from "@/lib/auth";
import { createMarketOffer, respondMarketOffer } from "@/lib/market";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin || URL.parse(origin)?.host !== req.headers.get("host") || !req.headers.get("content-type")?.startsWith("application/json")) {
    return json({ error: "Geçersiz istek." }, 403);
  }
  const u = await currentUser();
  if (!u) return json({ error: "Teklif vermek için giriş yapmalısın." }, 401);
  if (!allow(`teklif:${u.id}`, 120, 10)) return json({ error: "Çok sık teklif gönderiyorsun, biraz bekle." }, 429);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return json({ error: "Geçersiz veri." }, 400);

  const action = String(body.action ?? "create");
  if (action === "create") {
    const listingId = Number(body.listingId);
    const offerPriceTl = Number(body.offerPriceTl);
    const message = typeof body.message === "string" ? body.message : undefined;
    if (!Number.isInteger(listingId) || listingId <= 0) return json({ error: "Geçersiz ilan." }, 400);
    const res = await createMarketOffer(u.id, listingId, offerPriceTl, message);
    if (!res.ok) return json({ error: res.error }, 422);
    revalidatePath("/ikinci-el/panel");
    return json({ ok: true });
  }

  const offerId = Number(body.offerId);
  if (!Number.isInteger(offerId) || offerId <= 0) return json({ error: "Geçersiz teklif." }, 400);
  if (action === "accepted" || action === "rejected" || action === "cancelled") {
    const reply = typeof body.reply === "string" ? body.reply : undefined;
    const res = await respondMarketOffer(u.id, offerId, action, reply);
    if (!res.ok) return json({ error: res.error }, 422);
    revalidatePath("/ikinci-el/panel");
    return json({ ok: true });
  }
  return json({ error: "Geçersiz işlem." }, 400);
}
