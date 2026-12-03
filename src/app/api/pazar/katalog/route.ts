import { lookupVolumeByIsbnForSell, searchCatalogForSell, seriesVolumesForSell } from "@/lib/market";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const isbn = sp.get("isbn")?.trim();
  if (isbn) {
    const match = await lookupVolumeByIsbnForSell(isbn);
    return Response.json({ match }, { headers: { "Cache-Control": "no-store" } });
  }
  const sid = Number(sp.get("seriesId"));
  if (Number.isInteger(sid) && sid > 0) {
    const volumes = await seriesVolumesForSell(sid);
    return Response.json({ volumes }, { headers: { "Cache-Control": "public, max-age=60" } });
  }
  const q = sp.get("q")?.trim() ?? "";
  const series = await searchCatalogForSell(q);
  return Response.json({ series }, { headers: { "Cache-Control": "public, max-age=60" } });
}
