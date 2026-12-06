import { INDEXNOW_KEY } from "@/lib/config";

/** IndexNow anahtar dosyası: arama motorları gönderilen URL'lerin bu siteye ait olduğunu buradan doğrular. */
export function GET() {
  return new Response(INDEXNOW_KEY, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" } });
}
