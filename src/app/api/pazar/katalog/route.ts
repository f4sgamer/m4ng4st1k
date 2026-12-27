import { json } from "@/lib/api";
import { allow, clientIp } from "@/lib/auth";
import { lookupVolumeByIsbnForSell, searchCatalogForSell, seriesVolumesForSell } from "@/lib/market";

export async function GET(req: Request) {
  if (!allow(`pazar-katalog:${await clientIp()}`, 120, 1)) return json({ error: "Çok sık arama yapıyorsun, biraz bekle." }, 429);
  const sp = new URL(req.url).searchParams;
  const isbn = sp.get("isbn")?.trim();
  if (isbn) {
    const match = await lookupVolumeByIsbnForSell(isbn);
    return Response.json({ match }, { headers: { "Cache-Control": "no-store" } });
  }
  const sid = Number(sp.get("seriesId"));
  if (Number.isInteger(sid) && sid > 0 && sid < 2 ** 31) {
    const volumes = await seriesVolumesForSell(sid);
    return Response.json({ volumes }, { headers: { "Cache-Control": "public, max-age=60" } });
  }
  const q = sp.get("q")?.trim().slice(0, 80) ?? "";
  const series = await searchCatalogForSell(q);
  return Response.json({ series }, { headers: { "Cache-Control": "public, max-age=60" } });
}
