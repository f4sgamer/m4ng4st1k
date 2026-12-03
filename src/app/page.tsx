import Link from "next/link";
import { activeSponsored, listNews, newest, preorderVolumes, realDrops, recentlyRestocked } from "@/db/queries";
import { AutoCarousel } from "@/components/AutoCarousel";
import { MangaCard } from "@/components/MangaCard";
import { SearchForm } from "@/components/SearchForm";
import { SHOW_SECONDHAND } from "@/lib/config";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";

const newsDate = (iso: string) =>
  new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Istanbul" }).format(new Date(iso));

export default async function Home() {
  const [fresh, drops, preorders, restocks, news, sponsored] = await Promise.all([
    newest(16),
    realDrops(16),
    preorderVolumes(10),
    recentlyRestocked(12),
    listNews({ limit: 6 }),
    activeSponsored("home"),
  ]);

  return (
    <div className="space-y-8 md:space-y-12">
      {/* Sade arama alanı — mobilde Akakçe/Cimri tarzı kompakt, masaüstünde ferah */}
      <section className="glass-strong p-4 sm:p-6 md:p-7">
        <div className="mx-auto max-w-2xl text-center md:mx-0 md:text-left">
          <h1 className="page-title">En ucuz manga fiyatları, tek yerde.</h1>
          <p className="mt-1.5 hidden text-sm text-muted sm:block">
            Türkiye’deki kitapçıları anlık karşılaştır, gerçek indirimleri yakala, yeni ciltleri ve kitaplığını takip et.
          </p>
          <div className="mt-3.5 md:mt-4">
            <SearchForm big />
          </div>
          {/* Mobilde kompakt hızlı şerit — Akakçe tarzı sade haplar */}
          <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-0.5 md:hidden">
            <Link href="/ara?dip=1" className="glass-btn shrink-0 rounded-full px-3 py-1 text-[11px]">Gerçek indirimler</Link>
            <Link href="/takvim" className="glass-btn shrink-0 rounded-full px-3 py-1 text-[11px]">Çıkış takvimi</Link>
            <Link href="/kesfet" className="glass-btn shrink-0 rounded-full px-3 py-1 text-[11px]">Fiyata göre keşfet</Link>
            <Link href="/oneri-botu" className="glass-btn shrink-0 rounded-full px-3 py-1 text-[11px]">Öneri Botu</Link>
          </div>
        </div>
      </section>

      {/* 1. EN ÜST SIRA: En Yeniler (Otomatik kayan, daha büyük kartlar, "Yeni" etiketli) */}
      {fresh.length > 0 && (
        <section aria-labelledby="yeni">
          <div className="mb-3 flex items-baseline justify-between gap-3 md:mb-4">
            <div>
              <h2 id="yeni" className="page-title">En yeniler</h2>
              <p className="mt-0.5 text-xs text-muted sm:text-sm">Yeni çıkan Türkçe manga ciltleri ve güncel en ucuz fiyatları</p>
            </div>
            <Link href="/ara?sirala=yeni" className="shrink-0 text-xs font-semibold text-accent2 hover:underline sm:text-sm">
              Tümü →
            </Link>
          </div>
          <AutoCarousel ariaLabel="En yeni mangalar" speedPxPerSec={26}>
            {fresh.map((v, i) => (
              <div key={v.id} className="w-[11.5rem] shrink-0 sm:w-[13.5rem] md:w-[14.5rem]">
                <MangaCard v={v} eager={i < 5} forceNew large />
              </div>
            ))}
          </AutoCarousel>
        </section>
      )}

      {/* 2. GERÇEK İNDİRİMLER (Fiyat takibiyle doğrulanmış gerçek düşüşler) */}
      {drops.length > 0 && (
        <section aria-labelledby="indirimler">
          <div className="mb-3 flex items-baseline justify-between gap-3 md:mb-4">
            <div>
              <h2 id="indirimler" className="page-title">Gerçek indirimler</h2>
              <p className="mt-0.5 text-xs text-muted sm:text-sm">Fiyat takibi geçmişimize göre gerçekten fiyatı düşen ciltler</p>
            </div>
            <Link href="/ara?dip=1" className="shrink-0 text-xs font-semibold text-accent2 hover:underline sm:text-sm">
              Tümü →
            </Link>
          </div>
          <AutoCarousel ariaLabel="Gerçek indirimdeki mangalar" speedPxPerSec={24}>
            {drops.map((v, i) => (
              <div key={v.id} className="w-[11.5rem] shrink-0 sm:w-[13.5rem] md:w-[14.5rem]">
                <MangaCard v={v} eager={i < 4} large />
              </div>
            ))}
          </AutoCarousel>
        </section>
      )}

      {/* Ön Siparişe Açılanlar (varsa) */}
      {preorders.length > 0 && (
        <section aria-labelledby="onsiparis">
          <div className="mb-3 flex items-baseline justify-between gap-3 md:mb-4">
            <div>
              <h2 id="onsiparis" className="page-title">Ön sipariş &amp; yakında</h2>
              <p className="mt-0.5 text-xs text-muted sm:text-sm">Ön siparişe açılan veya çıkış tarihi yaklaşan ciltler</p>
            </div>
            <Link href="/takvim" className="shrink-0 text-xs font-semibold text-accent2 hover:underline sm:text-sm">
              Çıkış takvimi →
            </Link>
          </div>
          <AutoCarousel ariaLabel="Ön siparişteki mangalar" speedPxPerSec={22}>
            {preorders.map((v) => (
              <div key={v.id} className="w-[11.5rem] shrink-0 sm:w-[13.5rem] md:w-[14.5rem]">
                <MangaCard v={v} large />
              </div>
            ))}
          </AutoCarousel>
        </section>
      )}

      {sponsored.length > 0 && (
        <section aria-label="Öne çıkan mağaza" className="glass flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
          <div>
            <span className="inline-block rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-on-accent">Sponsorlu</span>
            <h2 className="mt-1.5 font-display text-xl font-semibold">{sponsored[0].store}</h2>
            <p className="text-sm text-muted">
              {sponsored[0].inStockCount} cilt stokta{sponsored[0].minPrice !== null ? ` · ${formatPrice(sponsored[0].minPrice)} ve üzeri` : ""}
            </p>
          </div>
          <a href={sponsored[0].homepage} target="_blank" rel="sponsored nofollow noopener" className="btn-primary text-sm">
            Mağazaya git →
          </a>
        </section>
      )}

      {/* Stoka geri dönenler */}
      {restocks.length > 0 && (
        <section aria-labelledby="stok">
          <div className="mb-3 flex items-baseline justify-between gap-3 md:mb-4">
            <div>
              <h2 id="stok" className="page-title">Stoka geri dönenler</h2>
              <p className="mt-0.5 text-xs text-muted sm:text-sm">Uzun süredir bulunamayıp yeniden satışa açılan ciltler</p>
            </div>
            <Link href="/ara?yenistok=1" className="shrink-0 text-xs font-semibold text-accent2 hover:underline sm:text-sm">
              Tümü →
            </Link>
          </div>
          <AutoCarousel ariaLabel="Stoka geri dönen mangalar" speedPxPerSec={22}>
            {restocks.map((v) => (
              <div key={v.id} className="w-[11.5rem] shrink-0 sm:w-[13.5rem] md:w-[14.5rem]">
                <MangaCard v={v} large />
              </div>
            ))}
          </AutoCarousel>
        </section>
      )}

      {/* Türkçe Manga Haberleri */}
      {news.items.length > 0 && (
        <section aria-labelledby="haberler-sec">
          <div className="mb-3 flex items-baseline justify-between gap-3 md:mb-4">
            <div>
              <h2 id="haberler-sec" className="page-title">Manga haberleri</h2>
              <p className="mt-0.5 text-xs text-muted sm:text-sm">Türkçe kaynaklardan her saat otomatik derlenen güncel manga haberleri</p>
            </div>
            <Link href="/haberler" className="shrink-0 text-xs font-semibold text-accent2 hover:underline sm:text-sm">
              Tüm haberler →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {news.items.map((n) => (
              <Link key={n.id} href={`/haberler/${n.slug}`} className="glass-card flex flex-col p-4">
                <div className="flex items-center justify-between gap-2 text-xs text-muted">
                  <span className="font-semibold text-accent2">{n.source}</span>
                  <time dateTime={n.publishedAt}>{newsDate(n.publishedAt)}</time>
                </div>
                <h3 className="mt-2 line-clamp-2 font-display text-base leading-snug font-semibold sm:text-lg">{n.title}</h3>
                {(n.highlight || n.summary) && (
                  <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted">{n.highlight || n.summary}</p>
                )}
                {n.seriesTitle && (
                  <span className="mt-auto flex items-center justify-between gap-2 pt-3 text-xs font-semibold text-accent2">
                    <span className="truncate">İlgili manga: {n.seriesTitle}</span>
                    {n.seriesMinPrice !== null && (
                      <span className="shrink-0 font-mono text-price">{formatPrice(n.seriesMinPrice)}~</span>
                    )}
                  </span>
                )}
              </Link>
            ))}
          </div>
        </section>
      )}

      {SHOW_SECONDHAND && (
        <section className="glass p-5 text-center">
          <Link href="/ikinci-el" className="btn-primary text-sm">Mangastik İkinci El Pazarı →</Link>
        </section>
      )}
    </div>
  );
}

