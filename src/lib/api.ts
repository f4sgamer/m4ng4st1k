/** API uçları için ortak yardımcılar. */
export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

/** Değişiklik yapan istekler yalnızca sitenin kendi sayfalarından kabul edilir. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  return Boolean(origin) && URL.parse(origin!)?.host === req.headers.get("host");
}
