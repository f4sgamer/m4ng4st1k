import { revalidatePath } from "next/cache";
import { allow, currentUser } from "@/lib/auth";
import { createMarketOrder, submitMarketReview, updateMarketOrder } from "@/lib/market";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin || URL.parse(origin)?.host !== req.headers.get("host") || !req.headers.get("content-type")?.startsWith("application/json")) {
    return json({ error: "Geçersiz istek." }, 403);
  }
  const u = await currentUser();
  if (!u) return json({ error: "Sipariş işlemi için giriş yapmalısın." }, 401);
  if (!allow(`siparis:${u.id}`, 120, 10)) return json({ error: "Çok sık işlem yapıyorsun, biraz bekle." }, 429);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return json({ error: "Geçersiz veri." }, 400);

  const action = String(body.action ?? "create");
  if (action === "create") {
    const listingId = Number(body.listingId);
    const deliveryMethod = body.deliveryMethod === "elden" ? "elden" : "kargo";
    const shippingAddress = typeof body.shippingAddress === "string" ? body.shippingAddress : undefined;
    const buyerNote = typeof body.buyerNote === "string" ? body.buyerNote : undefined;
    if (!Number.isInteger(listingId) || listingId <= 0) return json({ error: "Geçersiz ilan." }, 400);
    const res = await createMarketOrder(u.id, listingId, deliveryMethod, shippingAddress, buyerNote);
    if (!res.ok) return json({ error: res.error }, 422);
    revalidatePath("/ikinci-el");
    revalidatePath("/ikinci-el/panel");
    revalidatePath("/");
    return json({ ok: true, orderCode: res.orderCode });
  }

  const orderId = Number(body.orderId);
  if (!Number.isInteger(orderId) || orderId <= 0) return json({ error: "Geçersiz sipariş." }, 400);

  if (action === "review") {
    const res = await submitMarketReview(u.id, orderId, Number(body.rating), typeof body.comment === "string" ? body.comment : undefined);
    if (!res.ok) return json({ error: res.error }, 422);
    revalidatePath("/ikinci-el/panel");
    return json({ ok: true });
  }

  if (action === "ship" || action === "complete" || action === "dispute" || action === "cancel") {
    const res = await updateMarketOrder(u.id, orderId, action, {
      carrier: typeof body.carrier === "string" ? body.carrier : undefined,
      tracking: typeof body.tracking === "string" ? body.tracking : undefined,
    });
    if (!res.ok) return json({ error: res.error }, 422);
    revalidatePath("/ikinci-el");
    revalidatePath("/ikinci-el/panel");
    return json({ ok: true });
  }
  return json({ error: "Geçersiz işlem." }, 400);
}
