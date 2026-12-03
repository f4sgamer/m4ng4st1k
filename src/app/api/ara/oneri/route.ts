import { allow, clientIp } from "@/lib/auth";
import { searchSuggestions } from "@/db/queries";

export async function GET(req: Request) {
  const ip = await clientIp();
  if (!allow(`oneri:${ip}`, 180, 5)) return Response.json({ series: [], volumes: [], publishers: [] }, { status: 429 });
  const q = new URL(req.url).searchParams.get("q")?.trim().slice(0, 80) ?? "";
  if (q.length < 2) return Response.json({ series: [], volumes: [], publishers: [] }, { headers: { "Cache-Control": "no-store" } });
  const data = await searchSuggestions(q);
  return Response.json(data, { headers: { "Cache-Control": "private, max-age=30", "X-Robots-Tag": "noindex" } });
}
