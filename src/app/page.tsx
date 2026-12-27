import type { Metadata } from "next";
import { daysUntil, fairStatus, publicFairs, shortFairDates, todayTr } from "@/lib/fairs";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import {
  activeSponsored,
  calendarVolumes,
  listNews,
  preorderVolumes,
  type VolumeCard,
} from "@/db/queries";
import { cachedBestDiscounts, cachedDiscoverCatalog, cachedHeroFeatured, cachedNewest, cachedSiteStats } from "@/db/cached";
import { AdBanner } from "@/components/AdBanner";
import { Cover } from "@/components/Cover";
import { SearchForm } from "@/components/SearchForm";
import { SeasonMessage } from "@/components/Season";
import { getSeason } from "@/lib/season-server";
import { StoreLogo } from "@/components/StoreLogo";
import { getAdSettings } from "@/lib/ads";
import { SHOW_SECONDHAND } from "@/lib/config";
import { MarketGrid } from "@/components/market/MarketCard";
import { homeShowcase } from "@/lib/market";
import { bestDiscount } from "@/lib/discount";
import { formatPrice, volumeName } from "@/lib/text";

export const dynamic = "force-dynamic";

const PANEL_CLASSES = ["mag-p1", "mag-p2", "mag-p3", "mag-p4", "mag-p5"] as const;
const BUBBLE_CLASSES = ["mag-b1", "mag-b2", "mag-b3", "mag-b4", "mag-b5"] as const;
const PANEL_POS = ["50% 100%", "50% 0%", "50% 34%", "50% 70%", "50% 45%"] as const;

/** Konuşma balonu ve bağırma balonu: kuyruk gövdeyle tek çizgidir. */
const BALLOON = "M63.3 88.5A80 43 0 1 0 38.1 82.2Q39 100 24 115Q53 108 63.3 88.5Z";
const SHOUT =
  "M84.0 2.0L96.1 12.7L111.3 9.1L118.5 18.0L135.9 17.3L136.3 27.9L154.5 30.6L147.1 41.1L164.0 47.5L149.3 55.7L162.9 65.7L142.7 69.8L144.2 79.7L128.2 81.6L124.6 92.0L107.7 89.3L98.5 99.2L84.0 92.0L69.2 100.2L60.3 89.3L40.8 94.5L39.8 81.6L23.8 79.7L25.3 69.8L9.9 64.9L18.7 55.7L5.6 47.6L20.9 41.1L12.1 30.2L31.7 27.9L28.8 15.0L49.5 18.0L56.7 9.1L71.9 12.7Z";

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

export const metadata: Metadata = {
  ...pageMeta({
    title: "Mangastik — En Ucuz Manga Fiyatları ve Türkçe Manga Serileri",
    ogTitle: "Mangastik: En Ucuz Manga Fiyatları",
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

  const [stats, heroRaw, discounts, fresh, monthCal, preorders, news, catalog, sponsored, ads, showcase] = await Promise.all([
    cachedSiteStats(),
    cachedHeroFeatured(5),
    cachedBestDiscounts(7),
    cachedNewest(8),
    calendarVolumes(year, month),
    preorderVolumes(12),
    listNews({ limit: 6 }),
    cachedDiscoverCatalog(),
    activeSponsored("home"),
    getAdSettings(),
    // İkinci el ilanlar ana sayfada YALNIZCA "Ana Sayfa Vitrini" paketi alınmışsa görünür.
    SHOW_SECONDHAND ? homeShowcase(8) : Promise.resolve([]),
  ]);
  const { season } = await getSeason();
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

  // Çıkış listesi: önce bugünden sonrası (yakından uzağa), yer kalırsa bu ay çıkanlar (yeniden eskiye).
  // Tarihi belli olmayan ön siparişler takvime girmez.
  const coming = [...monthCal, ...preorders]
    .filter((v) => v.releaseDate !== null && v.releaseDate >= fairToday)
    .sort((a, b) => a.releaseDate!.localeCompare(b.releaseDate!));
  const out = monthCal.filter((v) => v.releaseDate !== null && v.releaseDate < fairToday).reverse();
  const calItems: VolumeCard[] = [];
  for (const item of [...coming, ...out]) {
    if (calItems.length >= 6) break;
    if (!calItems.some((x) => x.id === item.id)) calItems.push(item);
  }

  // Başla ve bitir: Türkçesi tamamlanmış ve bütün ciltleri şu an stokta olan çok ciltli seriler.
  // Eksik cildi olan seri burada gösterilmez; toplam fiyat gerçekten serinin tamamıdır.
  const completedSets = catalog
    .filter((s) => s.completed && s.volumes > 1 && s.inStockCount === s.volumes && s.totalCost > 0)
    .slice(0, 5);
  const [leadNews, ...otherNews] = news.items;

  return (
    <>
      {/* KAPAK: kırmızı dergi başlığı, arama kutusu ve 5 eğik manga paneli */}
      <section className="mag-cov" aria-label="Kapak">
        <div className="mag-in">
          <div className="mag-mast">
            <h1 className="mag-logo mag-dg">
              Mangastik<span className="sr-only"> — Türkçe manga fiyat karşılaştırma ve en ucuz manga</span>
            </h1>
            <div className="mag-find">
              {season?.message && <SeasonMessage season={season} />}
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
                tabIndex={-1}
                aria-hidden
              >
                <svg viewBox="0 0 168 118" preserveAspectRatio="none">
                  <path d={i === 2 ? SHOUT : BALLOON} vectorEffect="non-scaling-stroke" />
                </svg>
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
              <h2 id="indirimler">Bugün indirimde</h2>
              <Link href="/ara?sirala=indirim">Tüm indirimler</Link>
            </div>
            <div className="mag-drop">
              {discounts.map((v, i) => {
                const isBig = i === 0;
                const discount = bestDiscount(v);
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
                    </div>
                    {discount && <span className="mag-tag">%{discount.pct}</span>}
                    <h3>{volumeName(v.seriesTitle, v.number, v.label)}</h3>
                    <span className="mag-pr">{v.price !== null ? formatPrice(v.price) : "Stok yok"}</span>
                    <span className="mag-sm flex flex-col items-start gap-0.5">
                      {/* Eski fiyat satırı her kartta yer tutar: yan yana kartların fiyatları aynı hizada kalır */}
                      {discount ? (
                        <span>
                          {discount.kind === "liste" ? "Liste" : "Önceki"} <s>{formatPrice(discount.from)}</s>
                        </span>
                      ) : (
                        <span aria-hidden>&nbsp;</span>
                      )}
                      {v.store ? (
                        <span className="inline-flex max-w-full min-w-0 items-center gap-1.5">
                          <StoreLogo slug={v.storeSlug} name={v.store} size="xs" />
                          <span className="truncate">{v.store}</span>
                        </span>
                      ) : (
                        <span>{v.publisher}</span>
                      )}
                    </span>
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
                      {dayMonth && <span className="mag-cap">{dayMonth}</span>}
                    </div>
                    <h3>{volumeName(v.seriesTitle, v.number, v.label)}</h3>
                    <span className="mag-pr">{v.price !== null ? formatPrice(v.price) : v.isPreorder ? "Yakında" : "Stok yok"}</span>
                    <span className="mag-sm">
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

      {/* BÖLÜM 3 — MAVİ KÂĞIT: solda yaklaşan ve yeni çıkan ciltler, sağda fuarlar */}
      <section className="mag-sec mag-bu">
        <div className={`mag-in ${calItems.length > 0 && homeFairs.length > 0 ? "mag-two" : ""}`}>
          {calItems.length > 0 && (
            <section aria-labelledby="takvim" className="min-w-0">
              <div className="mag-hd">
                <h2 id="takvim">Çıkış takvimi</h2>
                <Link href="/takvim">Tüm takvim</Link>
              </div>
              <ul className="mag-toc">
                {calItems.map((v) => {
                  const meta = [shortDayMonth(v.releaseDate), v.publisher, v.isPreorder ? "ön sipariş" : null].filter(Boolean).join(", ");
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
                        <span className="mag-pp">{v.price !== null ? formatPrice(v.price) : v.isPreorder ? "Yakında" : "Stok yok"}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {homeFairs.length > 0 && (
            <section aria-labelledby="anime-fuarlari" className="min-w-0">
              <div className="mag-hd">
                <h2 id="anime-fuarlari">Fuarlar</h2>
                <Link href="/anime-fuarlari">Tüm fuarlar</Link>
              </div>
              <ul className="mag-toc mag-nw">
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
                        <span className="min-w-0">
                          <b>{f.name}</b>
                          <span className="mag-sm block truncate">
                            {f.city}, {f.venue}
                          </span>
                          {(ongoing || left <= 30) && (
                            <span className="mag-left">{ongoing ? "Şu an açık" : left === 1 ? "Yarın başlıyor" : `${left} gün kaldı`}</span>
                          )}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </section>

      {/* BÖLÜM 4 — YEŞİL KÂĞIT: manşet haber + diğer başlıklar */}
      {leadNews && (
        <section className="mag-sec mag-gn" aria-labelledby="haberler">
          <div className="mag-in">
            <div className="mag-hd">
              <h2 id="haberler">Manga haberleri</h2>
              <Link href="/haberler">Tüm haberler</Link>
            </div>
            <div className="mag-two">
              <Link href={`/haberler/${leadNews.slug}`} prefetch={false} className="mag-lead">
                {leadNews.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={leadNews.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
                )}
                <span className="mag-lead-tx">
                  <h3>{leadNews.title}</h3>
                  {leadNews.summary && <p className="line-clamp-3">{leadNews.summary}</p>}
                  <span className="mag-sm">
                    {[shortDayMonth(leadNews.publishedAt), leadNews.source].filter(Boolean).join(", ")}
                  </span>
                </span>
              </Link>
              <ul className="mag-toc mag-nw">
                {otherNews.map((n) => (
                  <li key={n.id}>
                    <Link href={`/haberler/${n.slug}`} prefetch={false}>
                      <span className="mag-sm">{shortDayMonth(n.publishedAt) ?? ""}</span>
                      <span>
                        <b>{n.title}</b>
                        <span className="mag-sm">{n.source}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Sponsorlu mağaza bloğu (aktifse) */}
      {sponsored.length > 0 && (
        <section className="mag-sec mag-wh" aria-label="Öne çıkan mağaza">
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
                Mağazaya git
              </a>
            </div>
          </div>
        </section>
      )}

      {ads.enabled && ads.adsenseClient && ads.slotHome && (
        <div className="mag-wh mag-ad px-4 pt-6">
          <div className="mag-in">
            <AdBanner client={ads.adsenseClient} slot={ads.slotHome} />
          </div>
        </div>
      )}

      {/* BÖLÜM 5 — BEYAZ KÂĞIT: Başla ve bitir — tamamlanan seriler */}
      {completedSets.length > 0 && (
        <section className="mag-sec mag-wh" aria-labelledby="tamamlananlar">
          <div className="mag-in">
            <div className="mag-hd">
              <h2 id="tamamlananlar">Başla ve bitir</h2>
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
                      sizes="(max-width: 1000px) 104px, 230px"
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

      {/* LACİVERT ŞERİT: Öneri Asistanı çağrısı */}
      <section className="mag-bot" aria-label="Öneri Asistanı">
        <div className="mag-in">
          <h2 className="mag-say">Ne okuyacağını seçemedin mi?</h2>
          <div className="flex flex-wrap gap-3">
            <Link className="mag-go" href="/oneri-asistani">
              Asistana sor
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
