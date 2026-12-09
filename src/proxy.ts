import { NextResponse, type NextRequest } from "next/server";
import { keywordForQuery } from "@/lib/seo-keywords";

/**
 * Site içi aramada "en ucuz manga nereden alınır", "naruto manga seti" gibi popüler bir arama ifadesi yazılırsa
 * (başka filtre yokken) kullanıcı sonuç listesi yerine doğrudan o başlıktaki rehber sayfasına gider.
 */
export function proxy(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const q = p.get("q");
  if (!q || [...p.keys()].some((k) => k !== "q")) return NextResponse.next();
  const kw = keywordForQuery(q);
  return kw ? NextResponse.redirect(new URL(`/${kw.slug}`, request.url), 307) : NextResponse.next();
}

export const config = { matcher: "/ara" };
