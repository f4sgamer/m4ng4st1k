import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  poweredByHeader: false,
  // Ayrı fuar sayfaları Haberler > Anime Fuarları alt kategorisinde birleşti
  async redirects() {
    return [
      { source: "/anime-fuarlari", destination: "/haberler?kategori=fuar", permanent: true },
      { source: "/fuar-takvimi", destination: "/haberler?kategori=fuar", permanent: true },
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
