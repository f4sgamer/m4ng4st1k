import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getNewsBySlug, relatedMangaForNews } from "@/db/queries";
import { AdBanner } from "@/components/AdBanner";
import { Cover } from "@/components/Cover";
import { MangaCard } from "@/components/MangaCard";
import { getAdSettings } from "@/lib/ads";
import { SITE_URL } from "@/lib/config";
import { formatPrice } from "@/lib/text";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = await getNewsBySlug((await params).slug);
  if (!item) return { title: "Haber bulunamadı" };
  return {
    title: `${item.title} — Manga Haberleri`,
    description: (item.highlight ?? item.summary ?? `${item.source} kaynaklı manga haberi: ${item.title}`).slice(0, 160),
    alternates: { canonical: `/haberler/${item.slug}` },
    openGraph: {
      type: "article",
      title: item.title,
      description: (item.highlight ?? item.summary ?? undefined)?.slice(0, 200),
      publishedTime: item.publishedAt,
      ...(item.imageUrl && { images: [item.imageUrl] }),
    },
  };
}

export default async function NewsDetailPage({ params }: Props) {
  const item = await getNewsBySlug((await params).slug);
  if (!item) notFound();

  const [related, ads] = await Promise.all([relatedMangaForNews(item), getAdSettings()]);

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
      ...(item.summary && { description: item.summary.slice(0, 300) }),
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

  // Uzun Türkçe özeti okunaklı paragraflara böl
  const paragraphs = (item.summary ?? "")
    .split(/(?<=[.!?])\s+/)
    .reduce<string[]>((acc, sentence) => {
      const last = acc[acc.length - 1];
      if (!last || last.length > 340) acc.push(sentence);
      else acc[acc.length - 1] = `${last} ${sentence}`;
      return acc;
    }, [])
    .filter(Boolean);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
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

        <div className="p-5 sm:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <span className="glass-pill px-3 py-0.5 font-semibold text-accent2">{item.source}</span>
            <time dateTime={item.publishedAt}>{published}</time>
          </div>

          <h1 className="mt-3 font-display text-2xl leading-tight font-bold sm:text-3xl">{item.title}</h1>

          {/* Haberin en can alıcı öne çıkan bölümü */}
          {item.highlight && (
            <blockquote className="mt-5 rounded-2xl border border-amber-600/25 border-l-4 border-l-accent2 bg-amber-500/8 p-4 text-sm leading-relaxed font-semibold text-ink sm:text-base">
              <span className="mb-1 block text-[11px] font-bold tracking-wide text-accent2 uppercase">
                Öne çıkan detay
              </span>
              {item.highlight}
            </blockquote>
          )}

          {paragraphs.length > 0 && (
            <div className="mt-5 space-y-3.5 text-sm leading-relaxed text-muted sm:text-base">
              {paragraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          )}

          <div className="mt-6 rounded-2xl border border-line bg-bg/55 p-4">
            <p className="text-xs text-muted">
              Haberin tam metni, görselleri ve tüm detayları için kaynak sayfaya geçebilirsin:
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <a
                href={`/haber-git/${item.id}`}
                target="_blank"
                rel="sponsored nofollow noopener"
                className="btn-primary px-6 py-2.5 text-sm"
              >
                Haberin devamını {item.source} üzerinde oku ↗
              </a>
              <Link href="/haberler" className="glass-btn rounded-full px-4 py-2 text-xs">
                ‹ Tüm haberler
              </Link>
            </div>
          </div>
        </div>
      </article>

      {ads.enabled && ads.adsenseClient && ads.slotNews && (
        <AdBanner client={ads.adsenseClient} slot={ads.slotNews} />
      )}

      {/* Haberle İlgili Mangalar & Güncel En Ucuz Ciltleri */}
      {related.series.length > 0 && (
        <section className="glass space-y-5 p-5 sm:p-6" aria-labelledby="ilgili-mangalar">
          <div>
            <p className="text-xs font-bold tracking-wide text-accent2 uppercase">Haberde geçen mangalar</p>
            <h2 id="ilgili-mangalar" className="mt-0.5 font-display text-xl font-bold sm:text-2xl">
              İlgili seriler ve Türkiye’deki en ucuz fiyatları
            </h2>
          </div>

          <ul className="grid gap-3 sm:grid-cols-2">
            {related.series.map((rs) => (
              <li key={rs.id}>
                <Link
                  href={`/seri/${rs.slug}`}
                  prefetch={false}
                  className="glass-card group flex items-center gap-3.5 p-3"
                >
                  <div className="w-14 shrink-0 overflow-hidden rounded-lg">
                    <Cover title={rs.title} url={rs.coverUrl} small sizes="56px" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-base font-bold text-ink group-hover:text-accent2">
                      {rs.title}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {rs.publisher} · {rs.volumes} cilt
                    </p>
                    <p className="mt-1 font-mono text-sm font-bold text-price">
                      {rs.minPrice !== null ? `${formatPrice(rs.minPrice)}'den başlayan fiyatlar` : "Stok takibinde"}
                    </p>
                  </div>
                  <span className="glass-btn shrink-0 rounded-full px-3 py-1 text-xs">Seriye git ›</span>
                </Link>
              </li>
            ))}
          </ul>

          {related.volumes.length > 0 && (
            <div className="border-t border-line pt-4">
              <p className="mb-3 text-xs font-semibold text-muted">Hemen karşılaştırabileceğin ilgili ciltler</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
                {related.volumes.map((v) => (
                  <MangaCard key={v.id} v={v} />
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
