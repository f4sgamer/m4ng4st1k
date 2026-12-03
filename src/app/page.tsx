import Link from "next/link";
import { activeSponsored, allTimeLows, dropPct, listNews, newest, recentlyRestocked, topDrops } from "@/db/queries";
import { MangaCard } from "@/components/MangaCard";
import { SearchForm } from "@/components/SearchForm";
import { listMarketListings } from "@/lib/market";
import { CONDITIONS } from "@/lib/market-shared";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";

const newsDate = (iso: string) =>
  new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Istanbul" }).format(new Date(iso));

export default async function Home() {
  const [drops, lows, fresh, restocks, news, market, sponsored] = await Promise.all([
    topDrops(12),
    allTimeLows(12),
    newest(12),
    recentlyRestocked(6),
    listNews({ limit: 4 }),
    listMarketListings({ limit: 4 }),
    activeSponsored("home"),
  ]);

  return (
    <div className="space-y-12">
      {/* Sade, amaca odaklı arama ve hızlı erişim alanı */}
      <section className="glass-strong p-6 md:p-8">
        <div className="max-w-3xl">
          <h1 className="page-title">Her manga cildinin en ucuz fiyatı, tek yerde.</h1>
          <p className="mt-2 text-sm text-muted md:text-base">
            Türkiye’deki kitapçıları anlık karşılaştır, %0 satıcı komisyonlu ikinci el pazarından al-sat yap, kişisel kitaplığını notlarınla paylaş.
          </p>
          <div className="mt-5">
            <SearchForm big />
          </div>
          <nav aria-label="Hızlı erişim" className="mt-4 flex flex-wrap gap-2 text-xs font-medium md:text-sm">
            <Link href="/ara?dip=1" className="glass-pill px-3.5 py-1.5">Tarihi dip fırsatlar</Link>
            <Link href="/ikinci-el" className="glass-pill px-3.5 py-1.5">İkinci el pazarı</Link>
            <Link href="/ikinci-el/sat" className="glass-pill px-3.5 py-1.5 font-semibold text-accent2">%0 komisyonla manga sat</Link>
            <Link href="/takvim" className="glass-pill px-3.5 py-1.5">Çıkış takvimi</Link>
            <Link href="/haberler" className="glass-pill px-3.5 py-1.5">Manga haberleri</Link>
            <Link href="/manga" className="glass-pill px-3.5 py-1.5">Tüm seriler</Link>
            <Link href="/kitapligim" className="glass-pill px-3.5 py-1.5">Özel kitaplığım</Link>
            <Link href="/tara" className="glass-pill px-3.5 py-1.5">Barkod (ISBN) tara</Link>
          </nav>
        </div>
      </section>

      {sponsored.length > 0 && (
        <section aria-label="Öne çıkan mağaza" className="glass flex flex-wrap items-center justify-between gap-4 p-5">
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

      {drops.length > 0 && (
        <section aria-labelledby="dusen">
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <div>
              <h2 id="dusen" className="page-title">Bugün fiyatı düşenler</h2>
              <p className="mt-0.5 text-sm text-muted">Son 24 saatte en yüksek oranda indirime giren ciltler</p>
            </div>
            <Link href="/ara?sirala=indirim" className="text-sm font-medium text-accent2 hover:underline">Tümü →</Link>
          </div>
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {drops.map((v, i) => <MangaCard key={v.id} v={v} eager={i < 6} note={dropPct(v)} />)}
          </div>
        </section>
      )}

      {lows.length > 0 && (
        <section aria-labelledby="dip">
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <div>
              <h2 id="dip" className="page-title">Tüm zamanların en düşükleri</h2>
              <p className="mt-0.5 text-sm text-muted">Sahte indirimsiz, fiyat geçmişinde görülen gerçek en düşük seviyeler</p>
            </div>
            <Link href="/ara?dip=1" className="text-sm font-medium text-accent2 hover:underline">Tümü →</Link>
          </div>
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {lows.map((v) => <MangaCard key={v.id} v={v} />)}
          </div>
        </section>
      )}

      {/* Mangastik İkinci El Manga Pazarı Vitrini & Satıcı Daveti */}
      <section aria-labelledby="ikinci-el-sec" className="glass p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-block rounded-full bg-emerald-600/15 px-3 py-0.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
              Satıcıya %0 Komisyon · İadede %100 Güvence İadesi
            </span>
            <h2 id="ikinci-el-sec" className="page-title mt-2">Mangastik İkinci El Pazarı</h2>
            <p className="mt-0.5 text-sm text-muted">
              Okuyup bitirdiğin mangaları 30 saniyede otomatik başlık &amp; açıklamayla sat; elden teslimde %0, kargolu satışta en düşük tavan güvence.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/ikinci-el/sat" className="btn-primary px-5 py-2 text-xs">
              + %0 Komisyonla Sat
            </Link>
            <Link href="/ikinci-el/komisyonlar" className="glass-pill px-4 py-2 text-xs font-semibold">
              Komisyonları kıyasla
            </Link>
            <Link href="/ikinci-el" className="glass-pill px-4 py-2 text-xs font-semibold">
              Tüm ilanlar →
            </Link>
          </div>
        </div>

        {market.items.length > 0 && (
          <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {market.items.map((item) => {
              const savePct = item.retailPrice && item.retailPrice > item.price
                ? Math.round(((item.retailPrice - item.price) / item.retailPrice) * 100)
                : 0;
              return (
                <Link key={item.id} href={`/ikinci-el/${item.slug}`} className="glass-card flex flex-col p-4">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="rounded-full bg-bg px-2.5 py-0.5 font-semibold">{CONDITIONS[item.condition]?.short ?? item.condition}</span>
                    {savePct >= 10 ? (
                      <span className="rounded-full bg-[#15803d] px-2 py-0.5 text-[10px] font-bold text-white">Sıfırından -%{savePct}</span>
                    ) : (
                      <span className="truncate text-muted">{item.city}</span>
                    )}
                  </div>
                  <h3 className="mt-2.5 line-clamp-2 font-semibold leading-snug">{item.title}</h3>
                  <p className="mt-1 text-xs text-muted">{item.city} · {item.sellerName}</p>
                  <p className="mt-auto pt-3 font-mono text-lg font-bold text-price">{formatPrice(item.price)}</p>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="yeni">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <div>
            <h2 id="yeni" className="page-title">Yeni çıkan ciltler</h2>
            <p className="mt-0.5 text-sm text-muted">Yayınevlerinden yeni gelen Türkçe manga ciltleri</p>
          </div>
          <Link href="/takvim" className="text-sm font-medium text-accent2 hover:underline">Çıkış takvimi →</Link>
        </div>
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {fresh.map((v) => <MangaCard key={v.id} v={v} />)}
        </div>
      </section>

      {restocks.length > 0 && (
        <section aria-labelledby="stok">
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <div>
              <h2 id="stok" className="page-title">Stoka geri dönenler</h2>
              <p className="mt-0.5 text-sm text-muted">Uzun süredir bulunamayıp yeniden satışa açılan ciltler</p>
            </div>
            <Link href="/ara?yenistok=1" className="text-sm font-medium text-accent2 hover:underline">Tümü →</Link>
          </div>
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {restocks.map((v) => <MangaCard key={v.id} v={v} />)}
          </div>
        </section>
      )}

      {/* Son Manga Haberleri */}
      {news.items.length > 0 && (
        <section aria-labelledby="haberler-sec">
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <div>
              <h2 id="haberler-sec" className="page-title">Manga haberleri</h2>
              <p className="mt-0.5 text-sm text-muted">Otomatik güncellenen Türkçe ve küresel manga dünyası gelişmeleri</p>
            </div>
            <Link href="/haberler" className="text-sm font-medium text-accent2 hover:underline">Tüm haberler →</Link>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {news.items.map((n) => (
              <Link key={n.id} href={`/haberler/${n.slug}`} className="glass-card flex flex-col p-4">
                <div className="flex items-center justify-between gap-2 text-xs text-muted">
                  <span className="font-semibold text-accent2">{n.source}</span>
                  <time dateTime={n.publishedAt}>{newsDate(n.publishedAt)}</time>
                </div>
                <h3 className="mt-2 line-clamp-3 font-display text-lg leading-snug font-semibold">{n.title}</h3>
                {n.summary && <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted">{n.summary}</p>}
                {n.seriesTitle && <span className="mt-auto pt-3 text-xs font-medium text-accent2">İlgili seri: {n.seriesTitle} →</span>}
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
