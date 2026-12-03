import type { Metadata } from "next";
import Link from "next/link";
import { listNews, listNewsSources } from "@/db/queries";
import { AdBanner } from "@/components/AdBanner";
import { Cover } from "@/components/Cover";
import { getAdSettings } from "@/lib/ads";
import { SITE_URL } from "@/lib/config";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Türkçe Manga Haberleri — Yeni Baskılar, Duyurular ve Gündem",
  description:
    "Her saat otomatik güncellenen Türkçe manga haberleri, yeni baskı duyuruları, anime uyarlamaları ve haberde geçen mangaların en ucuz fiyatları.",
  alternates: { canonical: "/haberler" },
};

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
    <div className="space-y-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb).replace(/</g, "\\u003c") }} />

      <section className="glass-strong space-y-4 p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600/15 px-2.5 py-0.5 font-bold text-emerald-800 dark:text-emerald-300">
                <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
                Her saat otomatik güncellenir · {totalAll} Türkçe haber
              </span>
            </div>
            <h1 className="page-title">Türkçe Manga Haberleri</h1>
            <p className="mt-1 max-w-2xl text-xs text-muted sm:text-sm">
              Yeni baskılar, seri duyuruları ve anime uyarlamaları Türkçe kaynaklardan saatlik derlenir; haberde geçen mangaların en ucuz fiyatları kartın hemen altında yer alır.
            </p>
          </div>
          <Link
            href={href({ sayfa: 1, mangali: !onlyWithManga })}
            className={`glass-btn rounded-full px-4 py-1.5 text-xs ${onlyWithManga ? "glass-btn-active" : ""}`}
          >
            {onlyWithManga ? "✓ Sadece mangası eşleşenler" : "Sadece mangası katalogda olanlar"}
          </Link>
        </div>

        {/* Kaynak filtreleri */}
        {sources.length > 1 && (
          <nav aria-label="Haber kaynakları" className="no-scrollbar flex gap-1.5 overflow-x-auto border-t border-line pt-3">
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
      </section>

      {!items.length ? (
        <div className="glass p-10 text-center text-sm text-muted">
          Bu filtreye uyan Türkçe manga haberi bulunamadı.
          {(source || onlyWithManga) && (
            <p className="mt-3">
              <Link href="/haberler" className="glass-btn rounded-full px-4 py-1.5 text-xs">Tüm haberleri göster</Link>
            </p>
          )}
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((n) => (
            <li key={n.id}>
              <article className="glass-card flex h-full flex-col overflow-hidden">
                {n.imageUrl && (
                  <Link href={`/haberler/${n.slug}`} prefetch={false} className="block aspect-[16/9] overflow-hidden bg-bg">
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
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-accent2">{n.source}</span>
                    <time dateTime={n.publishedAt} className="text-muted">{fmtDate(n.publishedAt)}</time>
                  </div>

                  <h2 className="mt-2 font-display text-lg leading-snug font-semibold">
                    <Link href={`/haberler/${n.slug}`} prefetch={false} className="hover:text-accent2">
                      {n.title}
                    </Link>
                  </h2>

                  {n.highlight && (
                    <p className="mt-2.5 rounded-xl border-l-2 border-accent2 bg-bg/55 px-3 py-2 text-xs leading-relaxed font-medium text-ink">
                      {n.highlight}
                    </p>
                  )}

                  {n.summary && (
                    <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted">{n.summary}</p>
                  )}

                  {/* Haberle ilgili katalog mangası — kapaklı & fiyatlı hızlı kart */}
                  {n.seriesSlug && n.seriesTitle && (
                    <Link
                      href={`/seri/${n.seriesSlug}`}
                      prefetch={false}
                      className="mt-3 flex items-center gap-2.5 rounded-xl border border-line bg-bg/55 p-2 transition-colors hover:border-accent2 hover:bg-bg"
                    >
                      <div className="w-9 shrink-0 overflow-hidden rounded-md">
                        <Cover title={n.seriesTitle} url={n.seriesCoverUrl} small sizes="36px" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-bold tracking-wide text-accent2 uppercase">İlgili Manga</p>
                        <p className="truncate text-xs font-bold text-ink">{n.seriesTitle}</p>
                        <p className="text-[11px] text-muted">
                          {n.seriesVolumes ? `${n.seriesVolumes} cilt` : "Seri"}
                          {n.seriesMinPrice !== null ? ` · ${formatPrice(n.seriesMinPrice)}~` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-bold text-accent2">Fiyatlar ›</span>
                    </Link>
                  )}

                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3.5 text-xs">
                    <Link href={`/haberler/${n.slug}`} prefetch={false} className="font-semibold text-accent2 hover:underline">
                      Haberi &amp; ilgili mangaları gör →
                    </Link>
                    <a
                      href={`/haber-git/${n.id}`}
                      target="_blank"
                      rel="sponsored nofollow noopener"
                      className="glass-btn rounded-full px-3 py-1 text-[11px]"
                    >
                      Devamı ({n.source}) ↗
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
            <Link href={href({ sayfa: page - 1 })} className="glass-btn rounded-full px-4 py-1.5 text-xs">
              ‹ Önceki
            </Link>
          )}
          <span className="text-muted">Sayfa {page} / {totalPages}</span>
          {page < totalPages && (
            <Link href={href({ sayfa: page + 1 })} className="glass-btn rounded-full px-4 py-1.5 text-xs">
              Sonraki ›
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
