import { buildAdsTxt, getAdSettings } from "@/lib/ads";

export const dynamic = "force-dynamic";

export async function GET() {
  const settings = await getAdSettings();
  const body = buildAdsTxt(settings);
  return new Response(body || "# ads.txt henuz tanimlanmadi\n", {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
