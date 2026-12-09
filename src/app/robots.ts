import type { MetadataRoute } from "next";
import { DEMO, SHOW_SECONDHAND, SITE_URL } from "@/lib/config";

export default function robots(): MetadataRoute.Robots {
  if (DEMO) return { rules: { userAgent: "*", disallow: "/" } };
  // /ara?q= burada engellenmez: sayfa zaten noindex; engellenirse Google noindex etiketini göremez.
  const disallow = [
    "/git/", "/haber-git/", "/pazaryeri-git/", "/api/", "/yonetim", "/hesap", "/kitapligim", "/bildirimler", "/akis", "/giris", "/kayit", "/sifre", "/dogrula",
    ...(SHOW_SECONDHAND ? [] : ["/ikinci-el"]),
  ];
  return { rules: { userAgent: "*", allow: "/", disallow }, sitemap: `${SITE_URL}/sitemap.xml` };
}

