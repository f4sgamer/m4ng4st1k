import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mangastik — Manga Fiyat & Koleksiyon Kitaplığı",
    short_name: "Mangastik",
    description: "Türkiye'deki mağazalarda manga fiyat karşılaştırma, gerçek indirim radarı, barkod tarama ve kişisel koleksiyon kitaplığı.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#e1002d",
    lang: "tr",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
