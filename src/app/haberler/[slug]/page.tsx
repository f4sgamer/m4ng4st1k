import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getNewsBySlug, relatedMangaForNews } from "@/db/queries";
import { AdBanner } from "@/components/AdBanner";
import { Cover } from "@/components/Cover";
import { MangaCard } from "@/components/MangaCard";
import { PageBand, PageHero } from "@/components/PageBand";
import { getAdSettings } from "@/lib/ads";
import { SITE_URL } from "@/lib/config";
import { formatPrice } from "@/lib/text";
import { CannotPost, CommentForm } from "@/components/community/CommunityForms";
import { PostItem, TalkList } from "@/components/community/CommunityBits";
import { currentUser } from "@/lib/auth";
import { newsComments, postingProblem } from "@/lib/community";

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
      siteName: "Mangastik",
      locale: "tr_TR",
      url: `/haberler/${item.slug}`,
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

  const [related, ads, comments, user] = await Promise.all([relatedMangaForNews(item), getAdSettings(), newsComments(item.id), currentUser()]);
  const problem = postingProblem(user);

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
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <PageHero
        tone="gn"
        crumbs={[
          { label: "Ana sayfa", href: "/" },
          { label: "Manga Haberleri", href: "/haberler" },
        ]}
        eyebrow={
          <>
            <span className="mag-badge mag-badge-ink">{item.source}</span>
            <time dateTime={item.publishedAt} className="text-xs font-bold opacity-85">{published}</time>
          </>
        }
        title={item.title}
      />

      <PageBand tone="wh">
        <article className="mx-auto max-w-3xl space-y-6">
          {item.imageUrl && (
            <div className="aspect-[16/9] w-full overflow-hidden border-[3px] border-[var(--mag-border)] bg-bg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.imageUrl}
                alt={item.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          )}

          {item.highlight && (
            <blockquote className="border-[2.5px] border-[var(--mag-border)] border-l-[6px] border-l-[var(--mag-cover-bg)] bg-[var(--mag-yl-bg)] p-4 text-sm leading-relaxed font-bold text-[var(--mag-yl-ink)] sm:p-5 sm:text-base">
              <span className="mb-1 block text-[11px] font-extrabold tracking-wide uppercase opacity-80">
                Öne çıkan detay
              </span>
              {item.highlight}
            </blockquote>
          )}

          {paragraphs.length > 0 && (
            <div className="space-y-4 text-[15.5px] leading-[1.75] text-ink/90 sm:text-[17px]">
              {paragraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          )}

          <div className="mag-panel p-4 sm:p-5">
            <p className="text-xs font-medium text-muted sm:text-sm">
              Haberin tam metni, görselleri ve tüm detayları için kaynak sayfaya geçebilirsin:
            </p>
            <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
              <a
                href={`/haber-git/${item.id}`}
                target="_blank"
                rel="sponsored nofollow noopener"
                className="btn-primary w-full text-sm sm:w-auto"
              >
                Haberin devamını {item.source} üzerinde oku ↗
              </a>
              <Link href="/haberler" className="glass-btn w-full text-xs sm:w-auto">
                ‹ Tüm haberler
              </Link>
            </div>
          </div>

          {ads.enabled && ads.adsenseClient && ads.slotNews && (
            <AdBanner client={ads.adsenseClient} slot={ads.slotNews} />
          )}
        </article>
      </PageBand>

      <PageBand tone="wh" ariaLabelledBy="haber-yorumlari" className="talk-stage border-t-[3px] border-[var(--mag-border)]">
        <section className="mx-auto max-w-3xl space-y-5">
          <h2 id="haber-yorumlari" className="mag-section-h2">Okur yorumları ({comments.length})</h2>
          {comments.length > 0 ? (
            <TalkList>
              {comments.map((p) => (
                <PostItem key={p.id} p={p} viewerId={user?.id ?? null} readUpTo={0} anchor={`yorum-${p.id}`} />
              ))}
            </TalkList>
          ) : (
            <p className="text-sm text-muted">Bu haber hakkında ne düşünüyorsun? İlk yorumu sen yaz.</p>
          )}
          {problem ? (
            <CannotPost problem={problem} back={`/haberler/${item.slug}`} />
          ) : (
            <CommentForm target="news" targetId={item.id} handle={user?.handle ?? null} placeholder="Bu haber hakkında ne düşünüyorsun?" />
          )}
        </section>
      </PageBand>

      {/* Haberle İlgili Mangalar — Sarı Kâğıt Bandı */}
      {related.series.length > 0 && (
        <PageBand tone="yl" ariaLabelledBy="ilgili-mangalar" innerClassName="space-y-6">
          <div>
            <p className="text-xs font-extrabold tracking-wide uppercase opacity-80">Haberde geçen mangalar</p>
            <h2 id="ilgili-mangalar" className="mag-section-h2 mt-1">
              İlgili seriler ve Türkiye&apos;deki en ucuz fiyatları
            </h2>
          </div>

          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {related.series.map((rs) => (
              <li key={rs.id}>
                <Link
                  href={`/seri/${rs.slug}`}
                  prefetch={false}
                  className="glass-card group flex items-center gap-3.5 p-3.5"
                >
                  <div className="mag-cv w-14 shrink-0 !border-2">
                    <Cover title={rs.title} url={rs.coverUrl} fillContainer small sizes="56px" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 font-display text-base leading-snug text-ink group-hover:underline">
                      {rs.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs font-medium text-muted">
                      {rs.publisher} · {rs.volumes} cilt
                    </p>
                    <p className="mag-price mt-1 text-base text-price">
                      {rs.minPrice !== null ? `${formatPrice(rs.minPrice)}~` : "Stok takibinde"}
                    </p>
                  </div>
                  <span aria-hidden className="shrink-0 font-extrabold text-accent2">›</span>
                </Link>
              </li>
            ))}
          </ul>

          {related.volumes.length > 0 && (
            <div className="border-t-2 border-current/25 pt-5">
              <p className="mb-3.5 text-xs font-extrabold tracking-wide uppercase opacity-85">
                Hemen karşılaştırabileceğin ilgili ciltler
              </p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-6">
                {related.volumes.map((v) => (
                  <MangaCard key={v.id} v={v} />
                ))}
              </div>
            </div>
          )}
        </PageBand>
      )}
    </>
  );
}
