import type { Metadata } from "next";
import Link from "next/link";
import { LandingSection } from "@/components/LandingBits";
import { PageHero } from "@/components/PageBand";
import { KEYWORD_GROUPS, SEO_KEYWORDS } from "@/lib/seo-keywords";
import { breadcrumbLd, ldJson, pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/config";

export const metadata: Metadata = pageMeta({
  title: "Manga Rehberi — Fiyatlar, Öneriler, Seriler ve Yayınevleri",
  description:
    "Mangastik manga rehberi: en ucuz manga nereden alınır, manga fiyatları, türlere göre manga önerileri, popüler serilerin set fiyatları, yayınevleri ve manga hakkında merak edilenler.",
  ogTitle: "Manga Rehberi",
  path: "/manga-rehberi",
  keywords: ["manga rehberi", "manga önerileri", "manga fiyatları", "manga nereden alınır"],
});

export default function GuideHub() {
  const jsonLd = [
    breadcrumbLd([
      { name: "Ana sayfa", path: "/" },
      { name: "Manga rehberi", path: "/manga-rehberi" },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "Manga rehberi",
      numberOfItems: SEO_KEYWORDS.length,
      itemListElement: SEO_KEYWORDS.map((k, i) => ({ "@type": "ListItem", position: i + 1, name: k.h1, url: `${SITE_URL}/${k.slug}` })),
    },
  ];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />
      <PageHero
        tone="yl"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Manga rehberi" }]}
        title="Manga rehberi"
        subtitle="Manga hakkında en çok aranan soruların cevapları: nereden en ucuza alınır, ne okunur, hangi seri kaç cilt ve kaç TL."
      />
      {KEYWORD_GROUPS.map((gr, i) => {
        const items = SEO_KEYWORDS.filter((k) => k.group === gr);
        const id = `grup-${i}`;
        return (
          <LandingSection key={gr} id={id} title={gr} tone={i % 2 ? "mag-yl" : ""}>
            <nav aria-labelledby={id} className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((k) => (
                <Link key={k.slug} href={`/${k.slug}`} className="text-sm font-bold hover:underline">
                  {k.h1}
                </Link>
              ))}
            </nav>
          </LandingSection>
        );
      })}
    </>
  );
}
