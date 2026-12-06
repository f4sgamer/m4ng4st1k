import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { listNews, listNewsSources } from "@/db/queries";
import { AdBanner } from "@/components/AdBanner";
import { Cover } from "@/components/Cover";
import { PageBand, PageHero } from "@/components/PageBand";
import { getAdSettings } from "@/lib/ads";
import { SITE_URL } from "@/lib/config";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMeta({
  title: "Türkçe Manga Haberleri — Yeni Baskılar, Duyurular ve Gündem",
  description:
    "Her saat otomatik güncellenen Türkçe manga haberleri, yeni manga duyuruları, anime uyarlamaları ve haberde geçen mangaların en ucuz fiyatları.",
  path: "/haberler",
  keywords: ["manga haberleri", "türkçe manga haberleri", "yeni manga duyuruları", "anime haberleri"],
});

const fmtDate = (iso: string) =>
  new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Istanbul",
  }).format(new Date(iso));

type Props = { searchParams: Promise<{ sayfa?: string; kaynak?: string; mangali?: string }> };

export default async function NewsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.sayfa) || 1);
  const source = sp.kaynak?.trim() || null;
  const onlyWithManga = sp.mangali === "1";
  const limit = 18;

  const [{ items, total }, sources, ads] = await Promise.all([
    listNews({ page, limit, source, onlyWithManga }),
    listNewsSources(),
    getAdSettings(),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const totalAll = sources.reduce((sum, x) => sum + x.n, 0);

  const href = (opts: { sayfa?: number; kaynak?: string | null; mangali?: boolean }) => {
    const p = new URLSearchParams();
    const k = opts.kaynak !== undefined ? opts.kaynak : source;
    const m = opts.mangali !== undefined ? opts.mangali : onlyWithManga;
    const s = opts.sayfa ?? 1;
    if (k) p.set("kaynak", k);
    if (m) p.set("mangali", "1");
    if (s > 1) p.set("sayfa", String(s));
    const qs = p.toString();
    return qs ? `/haberler?${qs}` : "/haberler";
  };

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Ana sayfa", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Manga Haberleri", item: `${SITE_URL}/haberler` },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb).replace(/</g, "\\u003c") }} />

      {/* YEŞİL KÂĞIT BAŞLIK BANDI (Ana sayfa haberler şeridiyle 1:1 uyumlu) */}
      <PageHero
        tone="gn"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Manga Haberleri" }]}
        eyebrow={
          <span className="mag-badge mag-badge-ink">
            <span className="size-2 rounded-full bg-[var(--mag-yellow)]" aria-hidden />
            Her saat otomatik güncellenir · {totalAll} Türkçe haber
          </span>
        }
        title="Türkçe Manga Haberleri"
        subtitle="Yeni baskılar, seri duyuruları ve anime uyarlamaları Türkçe kaynaklardan saatlik derlenir; haberde geçen mangaların en ucuz fiyatları kartın hemen altında yer alır."
        actions={
          <Link
            href={href({ sayfa: 1, mangali: !onlyWithManga })}
            className={`glass-btn text-xs ${onlyWithManga ? "glass-btn-active" : ""}`}
          >
            {onlyWithManga ? "✓ Sadece mangası eşleşenler" : "Sadece mangası katalogda olanlar"}
          </Link>
        }
      >
        {sources.length > 1 && (
          <nav aria-label="Haber kaynakları" className="mag-tabs pt-1">
            <Link href={href({ sayfa: 1, kaynak: null })} className={`tab text-xs ${!source ? "tab-on" : ""}`}>
              Tümü ({totalAll})
            </Link>
            {sources.map((src) => (
              <Link
                key={src.source}
                href={href({ sayfa: 1, kaynak: src.source })}
                className={`tab text-xs ${source === src.source ? "tab-on" : ""}`}
              >
                {src.source} ({src.n})
              </Link>
            ))}
          </nav>
        )}
      </PageHero>

      <PageBand tone="wh" innerClassName="space-y-8">
        {!items.length ? (
          <div className="mag-panel p-10 text-center">
            <p className="text-sm text-muted">Bu filtreye uyan Türkçe manga haberi bulunamadı.</p>
            {(source || onlyWithManga) && (
              <Link href="/haberler" className="btn-primary mt-4 text-xs">
                Tüm haberleri göster
              </Link>
            )}
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {items.map((n) => (
              <li key={n.id} className="min-w-0">
                <article className="glass-card flex h-full min-w-0 flex-col overflow-hidden">
                  {n.imageUrl && (
                    <Link
                      href={`/haberler/${n.slug}`}
                      prefetch={false}
                      className="block aspect-[16/9] overflow-hidden border-b-[2.5px] border-[var(--mag-border)] bg-bg"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={n.imageUrl}
                        alt={n.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition duration-300 hover:scale-[1.03]"
                      />
                    </Link>
                  )}
                  <div className="flex flex-1 flex-col p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="mag-badge mag-badge-ok">{n.source}</span>
                      <time dateTime={n.publishedAt} className="font-semibold text-muted">{fmtDate(n.publishedAt)}</time>
                    </div>

                    <h2 className="mt-2.5 break-words font-display text-lg leading-snug">
                      <Link href={`/haberler/${n.slug}`} prefetch={false} className="hover:underline">
                        {n.title}
                      </Link>
                    </h2>

                    {n.highlight && (
                      <p className="mt-3 border-l-4 border-[var(--mag-cover-bg)] bg-[var(--mag-gn-bg)] px-3 py-2 text-xs leading-relaxed font-semibold text-[var(--mag-gn-ink)]">
                        {n.highlight}
                      </p>
                    )}

                    {n.summary && (
                      <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-muted">{n.summary}</p>
                    )}

                    {/* Haberle ilgili katalog mangası */}
                    {n.seriesSlug && n.seriesTitle && (
                      <Link
                        href={`/seri/${n.seriesSlug}`}
                        prefetch={false}
                        className="mt-3.5 flex items-center gap-3 border-2 border-[var(--mag-border)] bg-[var(--mag-yl-bg)] p-2.5 text-[var(--mag-yl-ink)] transition-opacity hover:opacity-90"
                      >
                        <div className="mag-cv w-10 shrink-0 !border-2">
                          <Cover title={n.seriesTitle} url={n.seriesCoverUrl} fillContainer small sizes="40px" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] font-extrabold tracking-wide uppercase opacity-80">İlgili Manga</p>
                          <p className="truncate text-xs font-extrabold">{n.seriesTitle}</p>
                          <p className="text-[11px] font-bold opacity-85">
                            {n.seriesVolumes ? `${n.seriesVolumes} cilt` : "Seri"}
                            {n.seriesMinPrice !== null ? (
                              <>
                                {" · "}
                                <span className="mag-price text-xs">{formatPrice(n.seriesMinPrice)}~</span>
                              </>
                            ) : null}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs font-extrabold">Fiyatlar ›</span>
                      </Link>
                    )}

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t-2 border-line pt-3.5 text-xs">
                      <Link href={`/haberler/${n.slug}`} prefetch={false} className="book-a">
                        Haberi oku →
                      </Link>
                      <a
                        href={`/haber-git/${n.id}`}
                        target="_blank"
                        rel="sponsored nofollow noopener"
                        className="glass-btn min-h-9 px-3 py-1 text-xs"
                      >
                        {n.source} ↗
                      </a>
                    </div>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}

        {ads.enabled && ads.adsenseClient && ads.slotNews && (
          <AdBanner client={ads.adsenseClient} slot={ads.slotNews} />
        )}

        {totalPages > 1 && (
          <nav aria-label="Sayfalar" className="flex items-center justify-center gap-3 pt-2 text-sm">
            {page > 1 && (
              <Link href={href({ sayfa: page - 1 })} className="glass-btn px-4 text-xs">
                ‹ Önceki
              </Link>
            )}
            <span className="mag-badge mag-badge-muted px-3 py-2 text-xs font-extrabold">
              {page} / {totalPages}
            </span>
            {page < totalPages && (
              <Link href={href({ sayfa: page + 1 })} className="glass-btn px-4 text-xs">
                Sonraki ›
              </Link>
            )}
          </nav>
        )}
      </PageBand>
    </>
  );
}
