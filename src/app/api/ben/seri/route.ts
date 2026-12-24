import { currentUser } from "@/lib/auth";
import { mySeriesVolumes } from "@/lib/mine";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

/** Kitaplık paneli: bir serinin ciltleri ve oturumdaki kullanıcının okuma/sahiplik durumu. */
export async function GET(req: Request) {
  const seriesId = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(seriesId) || seriesId <= 0 || seriesId >= 2 ** 31) return json({ error: "Geçersiz seri." }, 400);
  const u = await currentUser();
  if (!u) return json({ error: "Oturumun kapanmış. Yeniden giriş yap." }, 401);
  return json({ volumes: await mySeriesVolumes(u.id, seriesId) });
}
