import { json } from "@/lib/api";
import { allow, currentUser } from "@/lib/auth";
import { gifList } from "@/lib/chat-media";
import { isGifCat } from "@/lib/chat-shared";

/** GIF seçici: ?tur=laugh&s=0 ya da ?q=<anime adı> */
export async function GET(req: Request) {
  const u = await currentUser();
  if (!u) return json({ gifs: [] }, 401);
  if (!allow(`sohbet-gif:${u.id}`, 120, 5)) return json({ gifs: [], error: "Biraz yavaş 🙂" }, 429);
  const p = new URL(req.url).searchParams;
  const q = p.get("q")?.replace(/\s+/g, " ").trim().slice(0, 60) ?? "";
  const cat = p.get("tur") ?? "";
  if (q.length >= 3) return json({ gifs: await gifList({ anime: q }) });
  if (!isGifCat(cat)) return json({ gifs: [] }, 400);
  const page = Math.abs(Number.parseInt(p.get("s") ?? "0", 10) || 0) % 6;
  return json({ gifs: await gifList({ cat, page }) });
}
