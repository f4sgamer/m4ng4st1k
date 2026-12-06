import type { Metadata } from "next";
import Link from "next/link";
import { MarketGrid } from "@/components/market/MarketCard";
import { SavedSearchForm } from "@/components/market/SavedSearchForm";
import { PageBand, PageHero } from "@/components/PageBand";
import { currentUser } from "@/lib/auth";
import { SITE_URL } from "@/lib/config";
import { featuredListings, listMarketListings, marketStats, type MarketFilter, type MarketSort } from "@/lib/market";
import { CONDITIONS, TURKEY_CITIES, slugCity, type MarketCondition } from "@/lib/market-shared";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "İkinci El Manga Pazarı — Adil ve Şeffaf Komisyon",
  description:
    "Mangastik İkinci El Manga Pazarı: Yalnızca %5 satıcı komisyonu (tavan 125 TL), iadede %100 geri ödemeli alıcı güvencesi, elden teslimde %0 ücret. 30 saniyede ilan ver!",
  alternates: { canonical: "/ikinci-el", types: { "application/rss+xml": "/ikinci-el/feed.xml" } },
};

type SP = { q?: string; sehir?: string; durum?: string; teslimat?: string; tip?: string; sirala?: string; sayfa?: string; takas?: string; nadir?: string; min?: string; max?: string };
const SORTS: MarketSort[] = ["yeni", "ucuz", "avantaj", "pahali"];

export default async function SecondhandMarketPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const f: MarketFilter = {
    q: sp.q?.trim().slice(0, 80) ?? "",
    city: sp.sehir?.trim() ?? "",
    condition: sp.durum?.trim() ?? "",
    delivery: sp.teslimat?.trim() ?? "",
    type: sp.tip === "set" || sp.tip === "tek" ? sp.tip : "",
    sort: SORTS.includes(sp.sirala as MarketSort) ? (sp.sirala as MarketSort) : "yeni",
    page: Math.max(1, Number(sp.sayfa) || 1),
    limit: 24,
    swap: sp.takas === "1",
    rare: sp.nadir === "1",
    min: Number(sp.min) || null,
    max: Number(sp.max) || null,
  };
  const filtered = Boolean(f.q || f.city || f.condition || f.delivery || f.type || f.swap || f.rare || f.min || f.max);

  const [{ items, total }, featured, stats, user] = await Promise.all([
    listMarketListings(f),
    f.page === 1 ? featuredListings(f, 4) : Promise.resolve([]),
    marketStats(),
    currentUser(),
  ]);
  const featuredIds = new Set(featured.map((x) => x.id));
  const rest = items.filter((x) => !featuredIds.has(x.id));
  const totalPages = Math.max(1, Math.ceil(total / (f.limit ?? 24)));

  const href = (over: Record<string, string>) => {
    const p = new URLSearchParams();
    const merged: Record<string, string> = {
      q: f.q ?? "", sehir: f.city ?? "", durum: f.condition ?? "", teslimat: f.delivery ?? "", tip: f.type ?? "",
      sirala: f.sort === "yeni" ? "" : (f.sort ?? ""), takas: f.swap ? "1" : "", nadir: f.rare ? "1" : "",
      min: f.min ? String(f.min) : "", max: f.max ? String(f.max) : "", sayfa: "", ...over,
    };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const qs = p.toString();
    return qs ? `/ikinci-el?${qs}` : "/ikinci-el";
  };

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Ana sayfa", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "İkinci El Manga Pazarı", item: `${SITE_URL}/ikinci-el` },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: items.slice(0, 24).map((x, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE_URL}/ikinci-el/${x.slug}`, name: x.title })),
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <PageHero
        tone="yl"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "İkinci El Pazarı" }]}
        eyebrow={<span className="mag-badge mag-badge-ink">Yalnızca %5 Satıcı Komisyonu · İadede %100 Güvence İadesi</span>}
        title="İkinci El Manga Pazarı"
        subtitle="Okuyup bitirdiğin mangaları 30 saniyede sat, eksik ciltlerini sıfırından ucuza tamamla. Kargo kodlu güvenli ödeme, şeffaf ve tavanlı ücretler."
        actions={
          <>
            <Link href="/ikinci-el/sat" className="btn-primary text-xs sm:text-sm">+ 30 Saniyede Manga Sat</Link>
            {user && <Link href="/ikinci-el/toplu" className="glass-btn text-xs">Kitaplığından toplu sat</Link>}
            <Link href="/ikinci-el/komisyonlar" className="glass-btn text-xs">Ücretler</Link>
            <Link href="/ikinci-el/panel" className="glass-btn text-xs">Panelim</Link>
          </>
        }
      >
        <dl className="grid grid-cols-1 gap-3 pt-1 text-xs sm:grid-cols-3">
          <div className="mag-panel p-3.5">
            <dt className="font-extrabold text-ink">Satıcıya Yalnızca %5 (Tavan 125 TL)</dt>
            <dd className="mt-1 text-muted">Gizli kesinti yok; ilan verirken net kazancını kuruşu kuruşuna görürsün. İlan vermek ücretsiz.</dd>
          </div>
          <div className="mag-panel p-3.5">
            <dt className="font-extrabold text-ink">Para, Sen Onaylayana Kadar Bizde</dt>
            <dd className="mt-1 text-muted">Ödeme güvenli havuzda bekler; ürün sorunluysa güvence bedeli dahil %100 iade.</dd>
          </div>
          <div className="mag-panel p-3.5">
            <dt className="font-extrabold text-ink">Elden Teslimde %0 Ücret</dt>
            <dd className="mt-1 text-muted">Aynı şehirde yüz yüze teslimde ne satıcıdan ne alıcıdan ücret alınır.</dd>
          </div>
        </dl>

        <form action="/ikinci-el" method="get" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto_auto]">
          <input type="search" name="q" defaultValue={f.q} aria-label="İkinci el manga ara" placeholder="Seri, cilt, yayınevi veya şehir: Berserk 12, Kadıköy…" className="mag-input" />
          <select name="durum" defaultValue={f.condition} aria-label="Kondisyon" className="mag-select cursor-pointer">
            <option value="">Tüm kondisyonlar</option>
            {(Object.keys(CONDITIONS) as MarketCondition[]).map((k) => <option key={k} value={k}>{CONDITIONS[k].label}</option>)}
          </select>
          <select name="sehir" defaultValue={f.city} aria-label="Şehir" className="mag-select cursor-pointer">
            <option value="">Tüm şehirler</option>
            {TURKEY_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select name="sirala" defaultValue={f.sort} aria-label="Sıralama" className="mag-select cursor-pointer">
            <option value="yeni">En yeni ilanlar</option>
            <option value="ucuz">En ucuz fiyat</option>
            <option value="avantaj">Sıfırına göre en avantajlı</option>
            <option value="pahali">En yüksek fiyat</option>
          </select>
          <button type="submit" className="btn-primary px-6 text-sm">Ara</button>
          <details className="sm:col-span-2 lg:col-span-5">
            <summary className="cursor-pointer text-xs font-bold">Fiyat aralığı</summary>
            <div className="mt-2 flex gap-2">
              <input type="number" name="min" min={0} defaultValue={f.min ?? ""} placeholder="En az TL" className="mag-input w-32 text-xs" />
              <input type="number" name="max" min={0} defaultValue={f.max ?? ""} placeholder="En çok TL" className="mag-input w-32 text-xs" />
            </div>
          </details>
        </form>
      </PageHero>

      <PageBand tone="wh" innerClassName="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="mag-tabs md:flex-wrap">
            <Link href={href({ tip: "", teslimat: "", takas: "", nadir: "" })} className={`tab text-xs ${!f.type && !f.delivery && !f.swap && !f.rare ? "tab-on" : ""}`}>Tümü ({stats.active})</Link>
            <Link href={href({ tip: f.type === "tek" ? "" : "tek" })} className={`tab text-xs ${f.type === "tek" ? "tab-on" : ""}`}>Tek Cilt</Link>
            <Link href={href({ tip: f.type === "set" ? "" : "set" })} className={`tab text-xs ${f.type === "set" ? "tab-on" : ""}`}>Setler</Link>
            <Link href={href({ nadir: f.rare ? "" : "1" })} className={`tab text-xs ${f.rare ? "tab-on" : ""}`}>Baskısı Tükenmiş</Link>
            <Link href={href({ takas: f.swap ? "" : "1" })} className={`tab text-xs ${f.swap ? "tab-on" : ""}`}>Takas Olur</Link>
            <Link href={href({ teslimat: f.delivery === "elden" ? "" : "elden" })} className={`tab text-xs ${f.delivery === "elden" ? "tab-on" : ""}`}>Elden (%0)</Link>
            <Link href={href({ teslimat: f.delivery === "kargo" ? "" : "kargo" })} className={`tab text-xs ${f.delivery === "kargo" ? "tab-on" : ""}`}>Kargolu</Link>
          </div>
          {filtered && <Link href="/ikinci-el" className="book-a text-xs">Filtreleri temizle ✕</Link>}
        </div>

        {f.q && (
          <div className="mag-panel flex flex-wrap items-center justify-between gap-3 p-3 text-xs">
            <span><b>“{f.q}”</b> için {total} ilan. Aradığını bulamadın mı? Alarm kur, ilan gelince haber verelim.</span>
            <SavedSearchForm q={f.q} compact isLoggedIn={Boolean(user)} back={href({})} />
          </div>
        )}

        {featured.length > 0 && (
          <section aria-labelledby="one-cikanlar" className="space-y-3">
            <h2 id="one-cikanlar" className="flex items-center gap-2 font-display text-lg">
              ★ Öne Çıkan İlanlar <Link href="/ikinci-el/komisyonlar#one-cikarma" className="text-[11px] font-medium text-muted underline">Reklam · nasıl çıkarım?</Link>
            </h2>
            <MarketGrid items={featured} />
          </section>
        )}

        {!items.length ? (
          <div className="mag-panel p-10 text-center">
            <p className="font-display text-xl">{filtered ? "Bu filtreye uyan ikinci el ilan bulunamadı" : "İlk ikinci el manga ilanını sen ver!"}</p>
            <p className="mx-auto mt-2 max-w-lg text-sm text-muted">Kitaplığında okuyup bitirdiğin mangaları 30 saniyede, şeffaf ve adil tarifeyle diğer koleksiyonculara ulaştır.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link href="/ikinci-el/sat" className="btn-primary px-6 text-sm">+ İlan Ver</Link>
              <Link href="/ikinci-el/komisyonlar" className="glass-btn px-5 text-sm">Şeffaf Ücret Hesaplayıcı</Link>
            </div>
          </div>
        ) : (
          <MarketGrid items={rest} />
        )}

        {totalPages > 1 && (
          <nav aria-label="Sayfalar" className="flex items-center justify-center gap-3 pt-2 text-sm">
            {(f.page ?? 1) > 1 && <Link href={href({ sayfa: String((f.page ?? 1) - 1) })} className="glass-btn px-4 text-xs">‹ Önceki</Link>}
            <span className="mag-badge mag-badge-muted px-3 py-2 text-xs">{f.page} / {totalPages}</span>
            {(f.page ?? 1) < totalPages && <Link href={href({ sayfa: String((f.page ?? 1) + 1) })} className="glass-btn px-4 text-xs">Sonraki ›</Link>}
          </nav>
        )}

        {(stats.series.length > 0 || stats.cities.length > 0) && (
          <div className="grid gap-6 border-t-2 border-line pt-6 sm:grid-cols-2">
            {stats.series.length > 0 && (
              <section>
                <h2 className="font-display text-base">Popüler serilerde ikinci el</h2>
                <ul className="mt-2 flex flex-wrap gap-2 text-xs">
                  {stats.series.map((s) => <li key={s.slug}><Link className="mag-badge mag-badge-muted" href={`/ikinci-el/seri/${s.slug}`}>{s.title} ({s.count})</Link></li>)}
                </ul>
              </section>
            )}
            {stats.cities.length > 0 && (
              <section>
                <h2 className="font-display text-base">Şehirlere göre (elden teslim)</h2>
                <ul className="mt-2 flex flex-wrap gap-2 text-xs">
                  {stats.cities.map((c) => <li key={c.city}><Link className="mag-badge mag-badge-muted" href={`/ikinci-el/sehir/${slugCity(c.city)}`}>{c.city} ({c.count})</Link></li>)}
                </ul>
              </section>
            )}
          </div>
        )}
      </PageBand>
    </>
  );
}
