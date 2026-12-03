import { revalidatePath } from "next/cache";
import { allow, currentUser } from "@/lib/auth";
import { createMarketListing, updateSellerListing, type CreateListingInput } from "@/lib/market";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin || URL.parse(origin)?.host !== req.headers.get("host") || !req.headers.get("content-type")?.startsWith("application/json")) {
    return json({ error: "Geçersiz istek." }, 403);
  }
  const u = await currentUser();
  if (!u) return json({ error: "İlan vermek için giriş yapmalısın." }, 401);
  if (!allow(`ilan:${u.id}`, 300, 12)) return json({ error: "Çok sık işlem yapıyorsun, biraz bekle." }, 429);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return json({ error: "Geçersiz veri." }, 400);

  const action = String(body.action ?? "create");
  if (action === "create") {
    const res = await createMarketListing(u.id, body as unknown as CreateListingInput);
    if (!res.ok) return json({ error: res.error }, 422);
    revalidatePath("/ikinci-el");
    revalidatePath("/ikinci-el/panel");
    revalidatePath("/");
    return json({ ok: true, id: res.id, slug: res.slug });
  }

  const listingId = Number(body.listingId);
  if (!Number.isInteger(listingId) || listingId <= 0) return json({ error: "Geçersiz ilan." }, 400);
  if (action === "sold" || action === "active" || action === "removed" || action === "price") {
    const res = await updateSellerListing(u.id, listingId, action, Number(body.priceTl));
    if (!res.ok) return json({ error: res.error }, 422);
    revalidatePath("/ikinci-el");
    revalidatePath("/ikinci-el/panel");
    revalidatePath("/");
    return json({ ok: true });
  }
  return json({ error: "Geçersiz işlem." }, 400);
}
