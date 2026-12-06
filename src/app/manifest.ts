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
    scope: "/",
    categories: ["shopping", "books", "entertainment"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    shortcuts: [
      { name: "Ara", short_name: "Ara", url: "/ara", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Barkod tara", short_name: "Tara", url: "/tara", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Kitaplığım", short_name: "Kitaplık", url: "/kitapligim", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Çıkış takvimi", short_name: "Takvim", url: "/takvim", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
