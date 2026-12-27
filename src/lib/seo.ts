import type { Metadata } from "next";
import { SITE_URL } from "./config";
import { bannerForPath, ogImages, type OgBanner } from "./og-banners";

/** Varsayılan paylaşım kartı. */
export const DEFAULT_OG_IMAGES = ogImages("ana");

/**
 * Sayfa düzeyinde tutarlı SEO meta verisi: canonical, Open Graph (site adı, tr_TR yerel ayarı, url) ve Twitter.
 * Next.js alt sayfadaki `openGraph` nesnesini köktekiyle birleştirmez, tamamen değiştirir; bu yüzden ortak alanlar
 * her sayfada buradan yeniden verilir.
 */
export function pageMeta(opts: {
  title: string;
  description: string;
  path: string;
  /** Open Graph başlığı (varsayılan: title). */
  ogTitle?: string;
  type?: "website" | "article" | "book";
  images?: { url: string; width?: number; height?: number; alt?: string }[];
  /** Paylaşım kartı (varsayılan: yola göre seçilir). */
  banner?: OgBanner;
  keywords?: string[];
  noindex?: boolean;
  /** Sayfanın kendi opengraph-image dosyası var: varsayılan görsel eklenmez. */
  ownImage?: boolean;
}): Metadata {
  const ogTitle = opts.ogTitle ?? opts.title;
  const description = clip(opts.description, 300);
  // openGraph nesnesi üst düzeninkini tamamen ezer; görselsiz sayfalar paylaşımda boş kalmasın.
  const images = opts.images ?? (opts.ownImage ? undefined : ogImages(opts.banner ?? bannerForPath(opts.path)));
  return {
    title: opts.title,
    description,
    ...(opts.keywords?.length && { keywords: opts.keywords }),
    alternates: { canonical: opts.path },
    openGraph: {
      type: opts.type === "book" ? "book" : opts.type ?? "website",
      siteName: "Mangastik",
      locale: "tr_TR",
      url: opts.path,
      title: ogTitle,
      description,
      ...(images && { images }),
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description,
      ...(images && { images: images.map((i) => i.url) }),
    },
    ...(opts.noindex && { robots: { index: false, follow: true } }),
  };
}

/** Metni kelime sınırında keser. */
export function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return `${(sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,.;:–-]+$/, "")}…`;
}

export const absUrl = (path: string) => (path.startsWith("http") ? path : `${SITE_URL}${path.startsWith("/") ? "" : "/"}${path}`);

/** JSON-LD'yi <script> içine güvenle gömmek için. */
export const ldJson = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");

/** FAQPage şeması. */
export function faqLd(items: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((i) => ({
      "@type": "Question",
      name: i.q,
      acceptedAnswer: { "@type": "Answer", text: i.a },
    })),
  };
}

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: absUrl(it.path) })),
  };
}
