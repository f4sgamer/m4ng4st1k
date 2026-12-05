import type { Metadata } from "next";
import Link from "next/link";
import { Cover } from "@/components/Cover";
import { PageBand, PageHero } from "@/components/PageBand";
import { SITE_URL } from "@/lib/config";
import { listMarketListings, marketStats } from "@/lib/market";
import { CONDITIONS, DELIVERY_MODES, TURKEY_CITIES, type DeliveryMode, type MarketCondition } from "@/lib/market-shared";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "İkinci El Manga Pazarı — Adil ve Şeffaf Komisyon | Mangastik",
  description:
    "Mangastik İkinci El Manga Pazarı: Yalnızca %5 satıcı komisyonu (tavan 125 TL), iadede %100 geri ödemeli alıcı güvencesi, elden teslimde %0 ücret. 30 saniyede ilan ver!",
  alternates: { canonical: "/ikinci-el" },
};

type Props = {
  searchParams: Promise<{
    q?: string;
    sehir?: string;
    durum?: string;
    teslimat?: string;
    tip?: string;
    sirala?: string;
    sayfa?: string;
  }>;
};

export default async function SecondhandMarketPage({ searchParams }: Props) {
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const city = sp.sehir?.trim() ?? "";
  const condition = sp.durum?.trim() ?? "";
  const delivery = sp.teslimat?.trim() ?? "";
  const type = sp.tip === "set" || sp.tip === "tek" ? sp.tip : "";
  const sort = sp.sirala === "ucuz" || sp.sirala === "avantaj" || sp.sirala === "pahali" ? sp.sirala : "yeni";
  const page = Math.max(1, Number(sp.sayfa) || 1);
  const limit = 24;

  const [{ items, total }, stats] = await Promise.all([
    listMarketListings({ q, city, condition, delivery, type, sort, page, limit }),
    marketStats(),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const href = (over: Record<string, string>) => {
    const p = new URLSearchParams();
    const merged = { q, sehir: city, durum: condition, teslimat: delivery, tip: type, sirala: sort === "yeni" ? "" : sort, sayfa: "", ...over };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const qs = p.toString();
    return qs ? `/ikinci-el?${qs}` : "/ikinci-el";
  };

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Ana sayfa", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "İkinci El Manga Pazarı", item: `${SITE_URL}/ikinci-el` },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb).replace(/</g, "\\u003c") }} />

      <PageHero
        tone="yl"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "İkinci El Pazarı" }]}
        eyebrow={
          <span className="mag-badge mag-badge-ink">
            Yalnızca %5 Satıcı Komisyonu · İadede %100 Güvence İadesi
          </span>
        }
        title="İkinci El Manga Pazarı"
        subtitle="Hem satıcıyı hem alıcıyı koruyan adil, şeffaf ve tavanlı ücret yapısı. Mangalarını 30 saniyede otomatik başlık & açıklamayla yükle; sıfır piyasa fiyatlarıyla kıyaslı gerçek alıcılarla buluş."
        actions={
          <>
            <Link href="/ikinci-el/sat" className="btn-primary text-xs sm:text-sm">
              + 30 Saniyede Manga Sat
            </Link>
            <Link href="/ikinci-el/komisyonlar" className="glass-btn text-xs">
              Ücret Hesaplayıcı
            </Link>
            <Link href="/ikinci-el/panel" className="glass-btn text-xs">
              İlanlarım &amp; Tekliflerim
            </Link>
          </>
        }
      >
        {/* 3 Net Avantaj Şeridi */}
        <dl className="grid grid-cols-1 gap-3 pt-1 text-xs sm:grid-cols-3">
          <div className="mag-panel p-3.5">
            <dt className="font-extrabold text-ink">Satıcıya Yalnızca %5 (Tavan 125 TL)</dt>
            <dd className="mt-1 text-muted">Sürpriz statü değişikliği veya gizli kesinti yok. İlan verirken net kazancını kuruşu kuruşuna görürsün.</dd>
          </div>
          <div className="mag-panel p-3.5">
            <dt className="font-extrabold text-ink">Alıcı Güvencesi %4,9 + 4,90 TL (Tavan 79 TL)</dt>
            <dd className="mt-1 text-muted">Yanlış veya hasarlı üründe alıcı güvence bedeli de kuruşu kuruşuna %100 iade edilir.</dd>
          </div>
          <div className="mag-panel p-3.5">
            <dt className="font-extrabold text-ink">Elden Teslimde %0 Ücret</dt>
            <dd className="mt-1 text-muted">Aynı şehirde yüz yüze teslimde ne satıcıdan ne alıcıdan komisyon veya kargo ücreti alınmaz.</dd>
          </div>
        </dl>

        {/* Arama ve Hızlı Filtreler */}
        <form action="/ikinci-el" method="get" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto_auto]">
          <input
            type="search"
            name="q"
            defaultValue={q}
            aria-label="İkinci el manga ara"
            placeholder="Seri, yazar, yayınevi veya şehir ara: Berserk, Kadıköy…"
            className="mag-input"
          />
          <select name="durum" defaultValue={condition} aria-label="Kondisyon" className="mag-select cursor-pointer">
            <option value="">Tüm kondisyonlar</option>
            {(Object.keys(CONDITIONS) as MarketCondition[]).map((k) => (
              <option key={k} value={k}>{CONDITIONS[k].label}</option>
            ))}
          </select>
          <select name="sehir" defaultValue={city} aria-label="Şehir" className="mag-select cursor-pointer">
            <option value="">Tüm şehirler</option>
            {TURKEY_CITIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select name="sirala" defaultValue={sort} aria-label="Sıralama" className="mag-select cursor-pointer">
            <option value="yeni">En yeni ilanlar</option>
            <option value="ucuz">En ucuz fiyat</option>
            <option value="avantaj">Sıfırına göre en avantajlı</option>
            <option value="pahali">En yüksek fiyat</option>
          </select>
          <button type="submit" className="btn-primary px-6 text-sm">
            Ara
          </button>
        </form>
      </PageHero>

      <PageBand tone="wh" innerClassName="space-y-6">
        {/* Hızlı Filtre Sekmeleri */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="mag-tabs md:flex-wrap">
            <Link href={href({ tip: "", teslimat: "" })} className={`tab text-xs ${!type && !delivery ? "tab-on" : ""}`}>
              Tümü ({stats.active})
            </Link>
            <Link href={href({ tip: "tek" })} className={`tab text-xs ${type === "tek" ? "tab-on" : ""}`}>
              Tek Cilt
            </Link>
            <Link href={href({ tip: "set" })} className={`tab text-xs ${type === "set" ? "tab-on" : ""}`}>
              Çoklu Setler
            </Link>
            <Link href={href({ teslimat: delivery === "elden" ? "" : "elden" })} className={`tab text-xs ${delivery === "elden" ? "tab-on" : ""}`}>
              Elden Teslim (%0)
            </Link>
            <Link href={href({ teslimat: delivery === "kargo" ? "" : "kargo" })} className={`tab text-xs ${delivery === "kargo" ? "tab-on" : ""}`}>
              Güvenli Kargo
            </Link>
          </div>

          {(q || city || condition || delivery || type) && (
            <Link href="/ikinci-el" className="book-a text-xs">
              Filtreleri temizle ✕
            </Link>
          )}
        </div>

        {/* İlan Kartları */}
        {!items.length ? (
          <div className="mag-panel p-10 text-center">
            <p className="font-display text-xl">
              {q || city || condition ? "Bu filtreye uyan ikinci el ilan bulunamadı" : "İlk ikinci el manga ilanını sen ver!"}
            </p>
            <p className="mx-auto mt-2 max-w-lg text-sm text-muted">
              Kitaplığında okuyup bitirdiğin mangaları 30 saniyede, şeffaf ve adil tarifeyle diğer koleksiyonculara ulaştır.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link href="/ikinci-el/sat" className="btn-primary px-6 text-sm">
                + İlan Ver
              </Link>
              <Link href="/ikinci-el/komisyonlar" className="glass-btn px-5 text-sm">
                Şeffaf Ücret Hesaplayıcı
              </Link>
            </div>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((item) => {
              const savingsPct =
                item.retailPrice && item.retailPrice > item.price
                  ? Math.round(((item.retailPrice - item.price) / item.retailPrice) * 100)
                  : 0;
              const photo = item.photos[0] ?? null;

              return (
                <li key={item.id}>
                  <Link href={`/ikinci-el/${item.slug}`} prefetch={false} className="glass-card group flex h-full flex-col overflow-hidden">
                    <div className="relative aspect-[4/3] overflow-hidden border-b-[2.5px] border-[var(--mag-border)] bg-bg">
                      {photo ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={photo} alt={item.title} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
                      ) : (
                        <div className="grid h-full w-full place-items-center p-3">
                          <div className="mag-cv w-24 !border-2">
                            <Cover title={item.seriesTitle ?? item.title} url={item.fallbackCover} fillContainer sizes="110px" small />
                          </div>
                        </div>
                      )}
                      <span className="mag-badge mag-badge-ink absolute top-0 left-0 border-0">
                        {CONDITIONS[item.condition]?.short ?? item.condition}
                      </span>
                      {savingsPct >= 10 && (
                        <span className="mag-badge mag-badge-drop absolute top-0 right-0 border-0 font-display">
                          -%{savingsPct}
                        </span>
                      )}
                      {item.isSet && (
                        <span className="mag-badge mag-badge-preorder absolute bottom-0 left-0 border-0">
                          {item.volumeCount} Cilt Set
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col p-3.5">
                      <h2 className="line-clamp-2 text-sm leading-snug font-extrabold group-hover:underline">
                        {item.title}
                      </h2>
                      <p className="mt-1 truncate text-xs font-medium text-muted">
                        {item.city}{item.district ? ` / ${item.district}` : ""} · {DELIVERY_MODES[item.deliveryMode as DeliveryMode]?.short}
                      </p>
                      <div className="mt-auto flex items-end justify-between gap-2 pt-3">
                        <div>
                          <p className="mag-price text-xl text-price">{formatPrice(item.price)}</p>
                          {item.retailPrice && item.retailPrice > item.price && (
                            <p className="text-[11px] font-medium text-muted">
                              Sıfırı: <s>{formatPrice(item.retailPrice)}</s>
                            </p>
                          )}
                        </div>
                        <span className="truncate text-[11px] font-semibold text-muted">
                          {item.sellerName}
                          {item.sellerRating ? ` · ★${item.sellerRating}` : ""}
                        </span>
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        {totalPages > 1 && (
          <nav aria-label="Sayfalar" className="flex items-center justify-center gap-3 pt-2 text-sm">
            {page > 1 && <Link href={href({ sayfa: String(page - 1) })} className="glass-btn px-4 text-xs">‹ Önceki</Link>}
            <span className="mag-badge mag-badge-muted px-3 py-2 text-xs">{page} / {totalPages}</span>
            {page < totalPages && <Link href={href({ sayfa: String(page + 1) })} className="glass-btn px-4 text-xs">Sonraki ›</Link>}
          </nav>
        )}
      </PageBand>
    </>
  );
}
