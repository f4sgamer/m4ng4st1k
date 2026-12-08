import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { countFairNews, listNews, listNewsSources } from "@/db/queries";
import { AdBanner } from "@/components/AdBanner";
import { FairCalendar } from "@/components/FairCalendar";
import { NewsCardItem } from "@/components/NewsCardItem";
import { PageBand, PageHero } from "@/components/PageBand";
import { getAdSettings } from "@/lib/ads";
import { SITE_URL } from "@/lib/config";
import { FAIR_NEWS_PATH, publicFairs, todayTr } from "@/lib/fairs";

export const dynamic = "force-dynamic";

type SP = { sayfa?: string; kaynak?: string; mangali?: string; kategori?: string };
type Props = { searchParams: Promise<SP> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const fair = (await searchParams).kategori === "fuar";
  return fair
    ? pageMeta({
        title: "Anime Fuarları ve Kitap Fuarı Takvimi — Etkinlik Haberleri, Tarih ve Adresler",
        description:
          "Türkiye'deki kitap fuarları ve anime/manga etkinliklerinin tarihleri, fuar alanı adresleri ve yol tarifi; anime fuarı, Japon kültürü festivali, cosplay ve imza günü haberleri.",
        path: FAIR_NEWS_PATH,
        keywords: ["anime fuarı", "kitap fuarı takvimi", "kitap fuarları 2027", "tüyap kitap fuarı", "cosplay yarışması", "japon kültür festivali"],
      })
    : pageMeta({
        title: "Türkçe Manga Haberleri — Yeni Baskılar, Duyurular ve Gündem",
        description:
          "Her saat otomatik güncellenen Türkçe manga haberleri, yeni manga duyuruları, anime uyarlamaları ve haberde geçen mangaların en ucuz fiyatları.",
        path: "/haberler",
        keywords: ["manga haberleri", "türkçe manga haberleri", "yeni manga duyuruları", "anime haberleri"],
      });
}

export default async function NewsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.sayfa) || 1);
  const source = sp.kaynak?.trim() || null;
  const fairCat = sp.kategori === "fuar";
  const onlyWithManga = !fairCat && sp.mangali === "1";
  const limit = 18;
  const today = todayTr();

  const [{ items, total }, sources, ads, fairCount, allCount, fairs] = await Promise.all([
    listNews({ page, limit, source, onlyWithManga, topic: fairCat ? "fuar" : null }),
    listNewsSources(fairCat ? "fuar" : null),
    getAdSettings(),
    countFairNews(),
    fairCat ? listNewsSources().then((x) => x.reduce((sum, r) => sum + r.n, 0)) : Promise.resolve(0),
    fairCat ? publicFairs() : Promise.resolve([]),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const totalCat = sources.reduce((sum, x) => sum + x.n, 0);
  const totalAll = fairCat ? allCount : totalCat;

  const href = (opts: { sayfa?: number; kaynak?: string | null; mangali?: boolean; fuar?: boolean }) => {
    const p = new URLSearchParams();
    const f = opts.fuar !== undefined ? opts.fuar : fairCat;
    // Kategori değişince kaynak filtresi sıfırlanır
    const k = opts.fuar !== undefined ? null : opts.kaynak !== undefined ? opts.kaynak : source;
    const m = !f && (opts.mangali !== undefined ? opts.mangali : onlyWithManga);
    const s = opts.sayfa ?? 1;
    if (f) p.set("kategori", "fuar");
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
      ...(fairCat ? [{ "@type": "ListItem", position: 3, name: "Anime Fuarları", item: `${SITE_URL}${FAIR_NEWS_PATH}` }] : []),
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb).replace(/</g, "\\u003c") }} />

      {/* YEŞİL KÂĞIT BAŞLIK BANDI (Ana sayfa haberler şeridiyle 1:1 uyumlu) */}
      <PageHero
        tone="gn"
        crumbs={
          fairCat
            ? [{ label: "Ana sayfa", href: "/" }, { label: "Manga Haberleri", href: "/haberler" }, { label: "Anime Fuarları" }]
            : [{ label: "Ana sayfa", href: "/" }, { label: "Manga Haberleri" }]
        }
        eyebrow={
          <span className="mag-badge mag-badge-ink">
            <span className="size-2 rounded-full bg-[var(--mag-yellow)]" aria-hidden />
            Her saat otomatik güncellenir · {totalAll} Türkçe haber
          </span>
        }
        title={fairCat ? "Anime Fuarları ve Etkinlikler" : "Türkçe Manga Haberleri"}
        subtitle={
          fairCat
            ? "Türkiye'deki kitap fuarları ve anime etkinliklerinin takvimi, fuar alanı adresleri ve yol tarifiyle; altında anime/manga fuarı, Japon kültürü festivali, cosplay ve imza günü haberleri."
            : "Yeni baskılar, seri duyuruları ve anime uyarlamaları Türkçe kaynaklardan saatlik derlenir; haberde geçen mangaların en ucuz fiyatları kartın hemen altında yer alır."
        }
        actions={
          !fairCat && (
            <Link
              href={href({ sayfa: 1, mangali: !onlyWithManga })}
              className={`glass-btn text-xs ${onlyWithManga ? "glass-btn-active" : ""}`}
            >
              {onlyWithManga ? "✓ Sadece mangası eşleşenler" : "Sadece mangası katalogda olanlar"}
            </Link>
          )
        }
      >
        <nav aria-label="Haber kategorileri" className="mag-tabs pt-1">
          <Link href={href({ fuar: false })} className={`tab text-xs ${!fairCat ? "tab-on" : ""}`}>
            Tüm haberler ({totalAll})
          </Link>
          <Link href={href({ fuar: true })} className={`tab text-xs ${fairCat ? "tab-on" : ""}`}>
            🎪 Anime Fuarları & Etkinlikler ({fairCount})
          </Link>
        </nav>
        {sources.length > 1 && (
          <nav aria-label="Haber kaynakları" className="mag-tabs pt-1">
            <Link href={href({ sayfa: 1, kaynak: null })} className={`tab text-xs ${!source ? "tab-on" : ""}`}>
              Tüm kaynaklar ({totalCat})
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
        {fairCat && page === 1 && !source && fairs.length > 0 && (
          <section aria-labelledby="fuar-takvimi" className="space-y-5">
            <div>
              <h2 id="fuar-takvimi" className="mag-section-h2">Fuar takvimi</h2>
              <p className="mt-1 text-sm text-muted">
                Türkiye&apos;deki kitap fuarları ve anime etkinlikleri: tarih, fuar alanı, yol tarifi ve takvime ekleme.
              </p>
            </div>
            <FairCalendar fairs={fairs} today={today} />
          </section>
        )}

        {fairCat && page === 1 && !source && <h2 className="mag-section-h2 pt-2">Fuar ve etkinlik haberleri</h2>}

        {!items.length ? (
          <div className="mag-panel p-10 text-center">
            <p className="text-sm text-muted">
              {fairCat
                ? "Henüz fuar veya etkinlik haberi yok; haber kaynakları her saat taranır."
                : "Bu filtreye uyan Türkçe manga haberi bulunamadı."}
            </p>
            {(source || onlyWithManga) && (
              <Link href={href({ sayfa: 1, kaynak: null, mangali: false })} className="btn-primary mt-4 text-xs">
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
