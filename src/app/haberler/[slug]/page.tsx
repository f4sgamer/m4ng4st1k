import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getNewsBySlug } from "@/db/queries";
import { SITE_URL } from "@/lib/config";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = await getNewsBySlug((await params).slug);
  if (!item) return { title: "Haber bulunamadı" };
  return {
    title: `${item.title} — Manga Haberleri`,
    description: item.summary ?? `${item.source} kaynaklı manga haberi: ${item.title}`,
    alternates: { canonical: `/haberler/${item.slug}` },
    openGraph: {
      type: "article",
      title: item.title,
      description: item.summary ?? undefined,
      publishedTime: item.publishedAt,
      ...(item.imageUrl && { images: [item.imageUrl] }),
    },
  };
}

export default async function NewsDetailPage({ params }: Props) {
  const item = await getNewsBySlug((await params).slug);
  if (!item) notFound();

  const published = new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Istanbul",
  }).format(new Date(item.publishedAt));

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      headline: item.title,
      ...(item.summary && { description: item.summary }),
      ...(item.imageUrl && { image: [item.imageUrl] }),
      datePublished: item.publishedAt,
      publisher: { "@type": "Organization", name: item.source },
      mainEntityOfPage: `${SITE_URL}/haberler/${item.slug}`,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Ana sayfa", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "Haberler", item: `${SITE_URL}/haberler` },
        { "@type": "ListItem", position: 3, name: item.title, item: `${SITE_URL}/haberler/${item.slug}` },
      ],
    },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <nav aria-label="Konum" className="flex items-center gap-1.5 text-xs text-muted">
        <Link href="/" className="hover:text-accent2">Ana sayfa</Link>
        <span>/</span>
        <Link href="/haberler" className="hover:text-accent2">Manga Haberleri</Link>
      </nav>

      <article className="glass-strong overflow-hidden">
        {item.imageUrl && (
          <div className="aspect-[16/9] w-full overflow-hidden bg-bg">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.imageUrl}
              alt={item.title}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
        )}

        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <span className="glass-pill px-3 py-0.5 font-semibold text-accent2">{item.source}</span>
            <time dateTime={item.publishedAt}>{published}</time>
            <span>· {item.language === "tr" ? "Türkçe" : "Global"}</span>
          </div>

          <h1 className="mt-3 font-display text-2xl leading-tight font-bold sm:text-3xl">{item.title}</h1>

          {item.summary && (
            <p className="mt-4 text-base leading-relaxed text-muted">{item.summary}</p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary px-6 py-2.5 text-sm"
            >
              Haberin tamamını {item.source} üzerinde oku ↗
            </a>
            <Link href="/haberler" className="glass-pill px-4 py-2 text-xs font-semibold">
              ‹ Tüm haberler
            </Link>
          </div>
        </div>
      </article>

      {item.seriesSlug && item.seriesTitle && (
        <section className="glass flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <p className="text-xs font-semibold text-accent2">İlgili manga serisi</p>
            <p className="mt-0.5 font-display text-xl font-bold">{item.seriesTitle}</p>
            <p className="text-xs text-muted">Türkiye mağazalarındaki en ucuz cilt fiyatlarını ve eksiklerini gör.</p>
          </div>
          <Link href={`/seri/${item.seriesSlug}`} className="btn-primary px-5 py-2 text-xs">
            Fiyatları karşılaştır →
          </Link>
        </section>
      )}
    </div>
  );
}
