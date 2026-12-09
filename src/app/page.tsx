import type { Metadata } from "next";
import { daysUntil, fairStatus, publicFairs, shortFairDates, todayTr } from "@/lib/fairs";
import { pageMeta } from "@/lib/seo";
import { LANDING_PAGES } from "@/lib/landing";
import Link from "next/link";
import {
  activeSponsored,
  bestDiscounts,
  calendarVolumes,
  discoverCatalog,
  heroFeatured,
  labelPct,
  listNews,
  newest,
  preorderVolumes,
  siteStats,
  type VolumeCard,
} from "@/db/queries";
import { AdBanner } from "@/components/AdBanner";
import { Cover } from "@/components/Cover";
import { SearchForm } from "@/components/SearchForm";
import { StoreLogo } from "@/components/StoreLogo";
import { getAdSettings } from "@/lib/ads";
import { SHOW_SECONDHAND } from "@/lib/config";
import { MarketGrid } from "@/components/market/MarketCard";
import { homeShowcase } from "@/lib/market";
import { formatPrice, volumeName } from "@/lib/text";

export const dynamic = "force-dynamic";

const PANEL_CLASSES = ["mag-p1", "mag-p2", "mag-p3", "mag-p4", "mag-p5"] as const;
const BUBBLE_CLASSES = ["mag-b1", "mag-b2", "mag-b3", "mag-b4", "mag-b5"] as const;
const PANEL_POS = ["50% 100%", "50% 0%", "50% 34%", "50% 70%", "50% 45%"] as const;

/** Kısa Türkçe gün + ay biçimi ("1 Aralık"). */
function shortDayMonth(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00+03:00` : iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    timeZone: "Europe/Istanbul",
  }).format(d);
}

/** Konuşma balonuna sığacak kısa seri + cilt etiketi ("Chainsaw Man 15"). */
function bubbleLabel(v: VolumeCard): string {
  const base = v.seriesTitle.split(/\s*[–—:(]\s*/)[0]?.trim() || v.seriesTitle;
  return v.number ? `${base} ${v.label ?? v.number}` : base;
}

/** İndirim kartı alt satırı ("Liste ₺230,00, Kitapyurdu"). */
function discountSubline(v: VolumeCard): string {
  const parts: string[] = [];
  if (v.listPrice && v.price !== null && v.listPrice > v.price) {
    parts.push(`Liste ${formatPrice(v.listPrice)}`);
  } else if (v.prevPrice && v.price !== null && v.prevPrice > v.price) {
    parts.push(`Önceki ${formatPrice(v.prevPrice)}`);
  }
  if (v.store) parts.push(v.store);
  else if (parts.length === 0) parts.push(v.publisher);
  return parts.join(", ");
}

export const metadata: Metadata = {
  ...pageMeta({
    title: "Mangastik — En Ucuz Manga Fiyatları ve Türkçe Manga Serileri",
    ogTitle: "Mangastik — En Ucuz Manga Fiyatları ve Türkçe Manga Serileri",
    description:
      "Türkiye'deki kitapçılarda en ucuz manga fiyatlarını anlık karşılaştır: Türkçe manga serileri, cilt cilt fiyatlar, gerçek indirimler, yeni çıkan mangalar, çıkış takvimi, anime devam rehberi ve manga haberleri.",
    path: "/",
  }),
  // Kök düzende "%s | Mangastik" şablonu ana sayfada marka adını ikiler; mutlak başlık kullanılır.
  title: { absolute: "Mangastik — En Ucuz Manga Fiyatları ve Türkçe Manga Serileri" },
};

export default async function Home() {
  const now = new Date();
  const istParts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "numeric",
    timeZone: "Europe/Istanbul",
  }).formatToParts(now);
  const year = Number(istParts.find((p) => p.type === "year")?.value ?? now.getFullYear());
  const month = Number(istParts.find((p) => p.type === "month")?.value ?? now.getMonth() + 1);
  const monthRaw = new Intl.DateTimeFormat("tr-TR", { month: "long", timeZone: "Europe/Istanbul" }).format(now);
  const monthHeading = `${monthRaw[0].toLocaleUpperCase("tr-TR")}${monthRaw.slice(1)} takvimi`;

  const [stats, heroRaw, discounts, fresh, monthCal, preorders, news, catalog, sponsored, ads, showcase] = await Promise.all([
    siteStats(),
    heroFeatured(5),
    bestDiscounts(7),
    newest(8),
    calendarVolumes(year, month),
    preorderVolumes(4),
    listNews({ limit: 4 }),
    discoverCatalog(),
    activeSponsored("home"),
    getAdSettings(),
    // İkinci el ilanlar ana sayfada YALNIZCA "Ana Sayfa Vitrini" paketi alınmışsa görünür.
    SHOW_SECONDHAND ? homeShowcase(8) : Promise.resolve([]),
  ]);
  const fairToday = todayTr();
  const homeFairs = (await publicFairs())
    .filter((f) => { const st = fairStatus(f, fairToday); return st === "ongoing" || st === "upcoming"; })
    .slice(0, 6);

  // 5 kapak panelini doldur (gerekirse yeni çıkanlarla tamamla)
  const heroPanels: VolumeCard[] = [...heroRaw];
  for (const item of fresh) {
    if (heroPanels.length >= 5) break;
    if (!heroPanels.some((x) => x.id === item.id)) heroPanels.push(item);
  }

  // Aylık takvim listesi: önce ön siparişler ve bu ayın ciltleri (4 kayıt)
  const calItems: VolumeCard[] = [];
  for (const item of [...preorders, ...monthCal, ...fresh]) {
    if (calItems.length >= 4) break;
    if (!calItems.some((x) => x.id === item.id)) calItems.push(item);
  }

  // Başla ve bitir: tamamlanan 5 seri (yetersizse popüler stoktaki serilerle tamamla)
  const completedPool = catalog.filter((s) => s.completed && s.totalCost > 0);
  const completedSets = [...completedPool.slice(0, 5)];
  if (completedSets.length < 5) {
    for (const s of catalog) {
      if (completedSets.length >= 5) break;
      if (s.totalCost > 0 && !completedSets.some((x) => x.id === s.id)) completedSets.push(s);
    }
  }

  return (
    <>
      {/* KAPAK: Kırmızı dergi başlığı, arama kutusu ve 5 eğik manga paneli */}
      <section className="mag-cov" aria-label="Kapak">
        <div className="mag-in">
          <div className="mag-mast">
            <h1 className="mag-logo mag-dg">
              Mangastik<span className="sr-only"> — Türkçe manga fiyat karşılaştırma ve en ucuz manga</span>
            </h1>
            <div className="mag-find">
              <p className="mag-find-sub">
                {stats.series} seri, {stats.stores} mağaza, en ucuz fiyat
              </p>
              <SearchForm variant="cover" big />
            </div>
          </div>
        </div>

        {heroPanels.length > 0 && (
          <div className="mag-panels">
            {heroPanels.slice(0, 5).map((v, i) => (
              <Link
                key={v.id}
                href={`/manga/${v.slug}`}
                className={`mag-pn ${PANEL_CLASSES[i]}`}
                aria-label={`${volumeName(v.seriesTitle, v.number, v.label)} — ${v.price !== null ? formatPrice(v.price) : "Detay"}`}
              >
                <Cover
                  title={v.seriesTitle}
                  number={v.number}
                  url={v.coverUrl}
                  priority={i < 3}
                  fillContainer
                  objectPosition={PANEL_POS[i]}
                  sizes="(max-width: 640px) 55vw, 28vw"
                />
              </Link>
            ))}

            {heroPanels.slice(0, 5).map((v, i) => (
              <Link
                key={`b-${v.id}`}
                href={`/manga/${v.slug}`}
                className={`mag-bl ${BUBBLE_CLASSES[i]}`}
              >
                <b>{v.price !== null ? formatPrice(v.price) : "Stok yok"}</b>
                <span>{bubbleLabel(v)}</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* BÖLÜM 1 — PEMBE KÂĞIT: Liste fiyatının çok altında (1 büyük + 6 küçük) */}
      {discounts.length > 0 && (
        <section className="mag-sec mag-pk" aria-labelledby="indirimler">
          <div className="mag-in">
            <div className="mag-hd">
              <h2 id="indirimler">Liste fiyatının çok altında</h2>
              <Link href="/ara?sirala=indirim">Tüm indirimler</Link>
            </div>
            <div className="mag-drop">
              {discounts.map((v, i) => {
                const isBig = i === 0;
                const pct = Math.max(v.realDropPct, labelPct(v));
                return (
                  <Link
                    key={v.id}
                    href={`/manga/${v.slug}`}
                    prefetch={false}
                    className={`mag-it ${isBig ? "mag-big" : ""}`}
                  >
                    <div className="mag-cv">
                      <Cover
                        title={v.seriesTitle}
                        number={v.number}
                        url={v.coverUrl}
                        eager={i < 4}
                        fillContainer
                        borrowed={v.borrowed}
                        sizes={isBig ? "(max-width: 640px) 48vw, 460px" : "(max-width: 640px) 48vw, 220px"}
                      />
                      {pct >= 5 && <span className="mag-tag">%{pct}</span>}
                    </div>
                    <h3>{volumeName(v.seriesTitle, v.number, v.label)}</h3>
                    <span className="mag-pr">{v.price !== null ? formatPrice(v.price) : "Stok yok"}</span>
                    {v.store ? (
                      <span className="mag-sm flex flex-col items-start gap-0.5">
                        {/* Liste/önceki fiyat satırı her kartta yer tutar: yan yana kartların fiyatları aynı hizada kalır */}
                        {v.listPrice && v.price !== null && v.listPrice > v.price ? (
                          <span>Liste {formatPrice(v.listPrice)}</span>
                        ) : v.prevPrice && v.price !== null && v.prevPrice > v.price ? (
                          <span>Önceki {formatPrice(v.prevPrice)}</span>
                        ) : (
                          <span aria-hidden>&nbsp;</span>
                        )}
                        <span className="inline-flex max-w-full min-w-0 items-center gap-1">
                          <StoreLogo slug={v.storeSlug} name={v.store} size="xs" />
                          <span className="truncate">{v.store}</span>
                        </span>
                      </span>
                    ) : (
                      <span className="mag-sm">{discountSubline(v)}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* BÖLÜM 2 — SARI KÂĞIT: Yeni çıkan ciltler (8'li şerit, mobilde yatay kaydırma) */}
      {fresh.length > 0 && (
        <section className="mag-sec mag-yl" aria-labelledby="yeni">
          <div className="mag-in">
            <div className="mag-hd">
              <h2 id="yeni">Yeni çıkan ciltler</h2>
              <Link href="/ara?sirala=yeni">Tüm yeniler</Link>
            </div>
            <div className="mag-row">
              {fresh.map((v, i) => {
                const dayMonth = shortDayMonth(v.releaseDate);
                return (
                  <Link key={v.id} href={`/manga/${v.slug}`} prefetch={false} className="mag-it">
                    <div className="mag-cv">
                      <Cover
                        title={v.seriesTitle}
                        number={v.number}
                        url={v.coverUrl}
                        eager={i < 4}
                        fillContainer
                        borrowed={v.borrowed}
                        sizes="(max-width: 640px) 44vw, 180px"
                      />
                    </div>
                    <h3>{volumeName(v.seriesTitle, v.number, v.label)}</h3>
                    <span className="mag-pr">{v.price !== null ? formatPrice(v.price) : "Yakında"}</span>
                    <span className="mag-sm">
                      {dayMonth ? (
                        <>
                          {dayMonth}
                          <br />
                        </>
                      ) : null}
                      {v.store ? (
                        <span className="mt-0.5 inline-flex max-w-full items-center gap-1 align-middle">
                          <StoreLogo slug={v.storeSlug} name={v.store} size="xs" />
                          <span className="truncate">{v.store}</span>
                        </span>
                      ) : (
                        v.publisher
                      )}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* BÖLÜM 3 — MAVİ KÂĞIT: Aylık Takvim */}
      <section className="mag-sec mag-bu" aria-labelledby="takvim">
        <div className="mag-in">
          <div className="mag-hd">
            <h2 id="takvim">{monthHeading}</h2>
            <Link href="/takvim">Tüm takvim</Link>
          </div>
          <ul className="mag-toc mag-toc-grid">
            {calItems.map((v) => {
              const dayMonth = shortDayMonth(v.releaseDate);
              const meta = [v.isPreorder ? "Ön sipariş" : null, dayMonth, v.publisher].filter(Boolean).join(", ");
              return (
                <li key={v.id}>
                  <Link href={`/manga/${v.slug}`} prefetch={false}>
                    <span className="mag-th">
                      <Cover
                        title={v.seriesTitle}
                        number={v.number}
                        url={v.coverUrl}
                        small
                        compact
                        fillContainer
                        objectPosition="50% 25%"
                        sizes="54px"
                      />
                    </span>
                    <span>
                      <b>{volumeName(v.seriesTitle, v.number, v.label)}</b>
                      <span className="mag-sm">{meta}</span>
                    </span>
                    <span className="mag-pp">{v.price !== null ? formatPrice(v.price) : "Yakında"}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* BÖLÜM 4 — YEŞİL KÂĞIT: Türkçe Manga Haberleri */}
      <section className="mag-sec mag-gn" aria-labelledby="haberler">
        <div className="mag-in">
          <div className="mag-hd">
            <h2 id="haberler">Manga haberleri</h2>
            <Link href="/haberler">Tüm haberler</Link>
          </div>
          {news.items.length > 0 ? (
            <ul className="mag-toc mag-toc-grid mag-nw">
              {news.items.map((n) => (
                <li key={n.id}>
                  <Link href={`/haberler/${n.slug}`} prefetch={false}>
                    <span className="mag-sm">
                      <b>{shortDayMonth(n.publishedAt) ?? ""}</b>
                    </span>
                    <span>
                      <b>{n.title}</b>
                      <span className="mag-sm">{n.source}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mag-sm">Güncel Türkçe manga haberleri yakında burada listelenecek.</p>
          )}
        </div>
      </section>

      {/* BÖLÜM 4b — PEMBE KÂĞIT: Anime ve kitap fuarları takvimi */}
      {homeFairs.length > 0 && (
        <section className="mag-sec mag-pk" aria-labelledby="anime-fuarlari">
          <div className="mag-in">
            <div className="mag-hd">
              <h2 id="anime-fuarlari">Anime fuarları takvimi</h2>
              <Link href="/anime-fuarlari">Tüm fuarlar</Link>
            </div>
            <ul className="mag-toc mag-toc-grid mag-nw">
              {homeFairs.map((f) => {
                const d = shortFairDates(f.startDate!, f.endDate);
                const ongoing = fairStatus(f, fairToday) === "ongoing";
                const left = ongoing ? 0 : daysUntil(f.startDate!, fairToday);
                return (
                  <li key={f.id}>
                    <Link href={`/anime-fuarlari?sehir=${encodeURIComponent(f.city)}`} prefetch={false}>
                      <span className="mag-sm">
                        <b>{d.days}</b>
                        {d.months}
                      </span>
                      <span>
                        <b>{f.name}</b>
                        <span className="mag-sm">
                          {f.city} · {f.venue} · {ongoing ? "Şu an açık" : left === 1 ? "Yarın başlıyor" : `${left} gün kaldı`}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}

      {/* Sponsorlu mağaza bloğu (aktifse) */}
      {sponsored.length > 0 && (
        <section className="mag-sec mag-wh pb-0" aria-label="Öne çıkan mağaza">
          <div className="mag-in">
            <div className="glass flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="flex flex-wrap items-center gap-4">
                <StoreLogo name={sponsored[0].store} size="lg" />
                <div>
                  <span className="inline-block bg-accent px-2.5 py-0.5 text-xs font-extrabold text-on-accent">
                    Sponsorlu
                  </span>
                  <h2 className="mt-1.5 font-display text-2xl">{sponsored[0].store}</h2>
                  <p className="text-sm text-muted">
                    {sponsored[0].inStockCount} cilt stokta
                    {sponsored[0].minPrice !== null ? ` · ${formatPrice(sponsored[0].minPrice)} ve üzeri` : ""}
                  </p>
                </div>
              </div>
              <a
                href={sponsored[0].homepage}
                target="_blank"
                rel="sponsored nofollow noopener"
                className="btn-primary text-sm"
              >
                Mağazaya git →
              </a>
            </div>
          </div>
        </section>
      )}

      {ads.enabled && ads.adsenseClient && ads.slotHome && (
        <div className="mag-wh px-4 pt-6">
          <div className="mag-in">
            <AdBanner client={ads.adsenseClient} slot={ads.slotHome} />
          </div>
        </div>
      )}

      {/* BÖLÜM 4 — BEYAZ KÂĞIT: Başla ve bitir — tamamlanan seriler */}
      {completedSets.length > 0 && (
        <section className="mag-sec mag-wh" aria-labelledby="tamamlananlar">
          <div className="mag-in">
            <div className="mag-hd">
              <h2 id="tamamlananlar">Başla ve bitir: tamamlanan seriler</h2>
              <Link href="/kesfet">Bütçene göre bul</Link>
            </div>
            <div className="mag-sets">
              {completedSets.map((s) => (
                <Link key={s.id} href={`/seri/${s.slug}`} prefetch={false}>
                  <span className="mag-top">
                    <Cover
                      title={s.title}
                      url={s.coverUrl}
                      fillContainer
                      objectPosition="50% 40%"
                      sizes="(max-width: 1000px) 104px, 240px"
                    />
                  </span>
                  <span className="mag-tx">
                    <b>{s.title}</b>
                    <span className="mag-sm">
                      {s.volumes} cilt, {s.publisher}
                    </span>
                    <span className="mag-pr">{formatPrice(s.totalCost)}</span>
                    <span className="mag-sm">Cilt başı {formatPrice(s.avgPrice)}</span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {showcase.length > 0 && (
        <section className="mag-sec mag-yl" aria-labelledby="ikinci-el-vitrin">
          <div className="mag-in space-y-4">
            <div className="mag-hd">
              <h2 id="ikinci-el-vitrin">İkinci el vitrini</h2>
              <Link href="/ikinci-el">Tüm ikinci el ilanlar</Link>
            </div>
            <p className="text-[11px] font-medium text-muted">Reklam · Bu ilanlar satıcıları tarafından vitrine çıkarıldı.</p>
            <MarketGrid items={showcase} headingLevel="h3" />
          </div>
        </section>
      )}

      {/* Arama motorları ve yeni ziyaretçiler için: genel sorguları ("en ucuz manga", "manga fiyatları") karşılayan rehberler */}
      <section className="mag-sec border-t-[3px] border-[var(--mag-border)]" aria-labelledby="manga-fiyat-rehberi">
        <div className="mag-in space-y-4">
          <div className="mag-hd">
            <h2 id="manga-fiyat-rehberi">En ucuz manga nereden alınır?</h2>
            <Link href="/manga-rehberi">Tüm manga rehberi</Link>
          </div>
          <p className="max-w-3xl text-sm leading-relaxed">
            Mangastik, Türkiye&apos;deki kitapçıların Türkçe manga fiyatlarını her gün tarayan bağımsız bir manga fiyat karşılaştırma
            sitesidir. Her cildin en ucuz ve en uygun fiyatlı teklifini, kargo dahil toplamını, fiyat geçmişini ve gerçek indirimleri tek
            sayfada görürsün; bir seriyi baştan sona en ucuza nasıl tamamlayacağını da hesaplarız.
          </p>
          <nav aria-label="Manga fiyat rehberleri" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {LANDING_PAGES.map((l) => (
              <Link key={l.path} href={l.path} className="glass-card block p-4 hover:underline">
                <b className="block">{l.label}</b>
                <span className="mag-sm">{l.blurb}</span>
              </Link>
            ))}
          </nav>
        </div>
      </section>

      {/* BÖLÜM 5 — LACİVERT ŞERİT: Yapay Zeka Öneri Asistanı çağrısı */}
      <section className="mag-bot" aria-label="Öneri Asistanı">
        <div className="mag-in">
          <h2>Ne okuyacağını seçemedin mi? Yapay zeka asistanına anlat, sana özel bulsun.</h2>
          <div className="flex flex-wrap gap-3">
            <Link className="mag-go" href="/oneri-asistani">
              Öneri Asistanı&apos;nı aç
            </Link>
            {SHOW_SECONDHAND && (
              <Link className="mag-in1" href="/ikinci-el">
                İkinci El Pazarı
              </Link>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
