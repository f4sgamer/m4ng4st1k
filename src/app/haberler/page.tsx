import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { countFairNews, listNews, listNewsSources } from "@/db/queries";
import { AdBanner } from "@/components/AdBanner";
import { NewsCardItem } from "@/components/NewsCardItem";
import { PageBand, PageHero } from "@/components/PageBand";
import { getAdSettings } from "@/lib/ads";
import { SITE_URL } from "@/lib/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMeta({
  title: "Türkçe Manga Haberleri — Yeni Baskılar, Duyurular ve Gündem",
  description:
    "Her saat otomatik güncellenen Türkçe manga haberleri, yeni manga duyuruları, anime uyarlamaları ve haberde geçen mangaların en ucuz fiyatları.",
  path: "/haberler",
  keywords: ["manga haberleri", "türkçe manga haberleri", "yeni manga duyuruları", "anime haberleri"],
});

type Props = { searchParams: Promise<{ sayfa?: string; kaynak?: string; mangali?: string }> };

export default async function NewsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.sayfa) || 1);
  const source = sp.kaynak?.trim() || null;
  const onlyWithManga = sp.mangali === "1";
  const limit = 18;

  const [{ items, total }, sources, ads, fairCount] = await Promise.all([
    listNews({ page, limit, source, onlyWithManga }),
    listNewsSources(),
    getAdSettings(),
    countFairNews(),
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
          <>
            <Link
              href={href({ sayfa: 1, mangali: !onlyWithManga })}
              className={`glass-btn text-xs ${onlyWithManga ? "glass-btn-active" : ""}`}
            >
              {onlyWithManga ? "✓ Sadece mangası eşleşenler" : "Sadece mangası katalogda olanlar"}
            </Link>
            <Link href="/anime-fuarlari" className="glass-btn text-xs">
              🎪 Anime fuarları & etkinlikler{fairCount ? ` (${fairCount})` : ""}
            </Link>
          </>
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
                <NewsCardItem n={n} />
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
