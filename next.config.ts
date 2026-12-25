import type { NextConfig } from "next";
import { mergeRedirects } from "./src/ingest/series-merges";

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  poweredByHeader: false,
  // Fuar takvimi "Anime Fuarları" sayfasında
  // Service worker her ziyarette yeniden kontrol edilsin ki güncellemeler hemen ulaşsın.
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] }];
  },
  async redirects() {
    return [
      { source: "/fuar-takvimi", destination: "/anime-fuarlari", permanent: true },
      // www alt alan adı tek adrese (kök alan adı) kalıcı yönlenir; kopya içerik oluşmaz.
      { source: "/:path*", has: [{ type: "host", value: "www.mangastik.com" }], destination: "https://mangastik.com/:path*", permanent: true },
      ...mergeRedirects(),
    ];
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "img.kitapyurdu.com", pathname: "/v1/getImage/**", search: "" },
      { protocol: "https", hostname: "i.dr.com.tr", pathname: "/cache/**", search: "" },
      { protocol: "https", hostname: "s4.anilist.co", pathname: "/file/anilistcdn/**", search: "" },
    ],
    // Kapaklar nadiren değişir; mağaza sunucularına gereksiz istek gitmesin.
    minimumCacheTTL: 60 * 60 * 24 * 30,
    deviceSizes: [640, 828],
    imageSizes: [128, 256, 384],
  },
};
export default config;
