import { allow, clientIp } from "@/lib/auth";
import { getVolume } from "@/db/queries";
import { checkAlerts } from "@/lib/alerts";
import { refreshVolume } from "@/ingest/live";
import { volumeDetail } from "@/lib/detail";

type Ctx = { params: Promise<{ slug: string }> };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

export async function GET(_req: Request, { params }: Ctx) {
  const v = await getVolume((await params).slug);
  return v ? json(await volumeDetail(v)) : json(null, 404);
}

/** Bayat fiyatları mağazalardan tazeler, sonra güncel hali döner. */
export async function POST(_req: Request, { params }: Ctx) {
  const ip = await clientIp();
  if (!allow(`live:${ip}`, 30, 5)) return json({ updated: 0, detail: null }, 429);
  const slug = (await params).slug;
  const v = await getVolume(slug);
  if (!v) return json(null, 404);
  const updated = await refreshVolume(v.id);
  if (updated) await checkAlerts(v.id).catch((e) => console.error("Alarm", e));
  return json({ updated, detail: updated ? await volumeDetail({ ...v }) : null });
}
