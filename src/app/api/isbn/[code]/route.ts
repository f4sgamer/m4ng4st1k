import { allow, clientIp, currentUser } from "@/lib/auth";
import { getVolumeByIsbn, offersFor } from "@/db/queries";
import { cleanIsbn13 } from "@/lib/text";
import { rows } from "@/db/client";
import { sql } from "drizzle-orm";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const ip = await clientIp();
  if (!allow(`isbn:${ip}`, 120, 5)) return json({ error: "Çok hızlı tarıyorsun, biraz bekle." }, 429);
  const isbn = cleanIsbn13((await params).code);
  if (!isbn) return json({ error: "Geçersiz ISBN-13 barkodu. 978 veya 979 ile başlayan 13 haneli kodu gir." }, 400);

  const v = await getVolumeByIsbn(isbn);
  if (!v) return json({ isbn, found: false }, 404);

  const [offers, user] = await Promise.all([offersFor(v.id), currentUser()]);
  let status: { loggedIn: boolean; owned: boolean; read: boolean; wish: boolean } = {
    loggedIn: Boolean(user), owned: false, read: false, wish: false,
  };
  if (user) {
    const [[c], [w]] = await Promise.all([
      rows<{ read: boolean }>(sql`SELECT read FROM collection_items WHERE user_id = ${user.id} AND volume_id = ${v.id}`),
      rows<{ x: number }>(sql`SELECT 1 AS x FROM wishlist_items WHERE user_id = ${user.id} AND volume_id = ${v.id}`),
    ]);
    status = { loggedIn: true, owned: Boolean(c), read: Boolean(c?.read), wish: Boolean(w) };
  }

  return json({
    isbn,
    found: true,
    volume: {
      id: v.id, slug: v.slug, seriesTitle: v.seriesTitle, seriesSlug: v.seriesSlug,
      number: v.number, label: v.label, publisher: v.publisher, coverUrl: v.coverUrl,
      price: v.price, store: v.store, isAllTimeLow: v.isAllTimeLow, realDropPct: v.realDropPct, oop: v.oop,
    },
    offers: offers.slice(0, 6).map((o) => ({ id: o.id, store: o.store, price: o.price, shipping: o.shipping, inStock: o.inStock })),
    status,
  });
}
