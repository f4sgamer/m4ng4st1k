import { json } from "@/lib/api";
import { allow, currentUser } from "@/lib/auth";
import { suggestPeople } from "@/lib/chat";

/** @ yazınca çıkan kişi önerileri. */
export async function GET(req: Request) {
  const u = await currentUser();
  if (!u) return json({ people: [] }, 401);
  if (!allow(`sohbet-kisi:${u.id}`, 200, 5)) return json({ people: [] }, 429);
  return json({ people: await suggestPeople(new URL(req.url).searchParams.get("q") ?? "", u.id) });
}
