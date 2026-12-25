import { json } from "@/lib/api";
import { allow, clientIp, currentUser } from "@/lib/auth";
import { roomList } from "@/lib/chat";

/** Sohbet listesi (okunmamış sayılarıyla) ya da ?q= ile arama. */
export async function GET(req: Request) {
  if (!allow(`sohbet-oda:${await clientIp()}`, 240, 5)) return json({ error: "Çok sık istek." }, 429);
  const u = await currentUser();
  const q = new URL(req.url).searchParams.get("q")?.trim().slice(0, 60) ?? "";
  return json({ rooms: await roomList(u?.id ?? null, q.length >= 2 ? q : ""), now: Date.now() });
}
