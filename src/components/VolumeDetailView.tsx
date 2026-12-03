"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Detail } from "@/lib/detail";
import type { Mine } from "@/lib/mine";
import { shortTitle } from "@/lib/shelf";
import { formatPrice, volumeName, volumeShort } from "@/lib/text";
import { BookActions } from "./BookActions";
import { Cover } from "./Cover";
import { MarketplaceLinks } from "./MarketplaceLinks";
import { PriceChart } from "./PriceChart";
import { StoreLogo } from "./StoreLogo";
import { useMine } from "./useMine";

export type VolumeListItem = {
  id: number;
  slug: string;
  number: number;
  label: string | null;
  price: number | null;
  coverUrl: string | null;
};

export type VolumeSeriesInfo = {
  slug: string;
  title: string;
  author: string | null;
  publisher: string;
  publisherSlug: string;
  genres: string[];
  summary: string;
  completed: boolean;
  jpStatus?: string | null;
  jpVolumes?: number | null;
  animeNote?: string | null;
  animeResumeVolume?: number | null;
};

const PER_PAGE = 28;

function shippingLabel(n: number | null): { text: string; free: boolean } {
  if (n === 0) return { text: "Kargo dahil (Ücretsiz)", free: true };
  if (n !== null && n > 0) return { text: `Kargo hariç (+${formatPrice(n)})`, free: false };
  return { text: "Kargo hariç", free: false };
}

/**
 * Ürün sayfası:
 * - PC'de cilt seçici, kapak, en ucuz fiyat, aksiyonlar ve mağazalar ilk ekrana tam sığar.
 * - Mobilde Akakçe/Cimri tarzı kompakt ve ekrana tam oturan fiyat karşılaştırma düzeni sunar.
 * - Her mağazanın yanında logosu, kargo dahil/hariç etiketi ve en ucuz mağazada parıltı bulunur.
 */
export function VolumeDetailView({
  series,
  volumes,
  initial,
  mine,
}: {
  series: VolumeSeriesInfo;
  volumes: VolumeListItem[];
  initial: Detail;
  mine: Mine | null;
}) {
  const api = useMine(mine);
  const [cur, setCur] = useState(initial);
  const [loading, setLoading] = useState<string | null>(null);
  const [live, setLive] = useState<"checking" | "done" | null>(null);
  const [pick, setPick] = useState<{ slug: string; p: number } | null>(null);
  const cache = useRef(new Map<string, Promise<Detail | null>>());

  const idx = useCallback((slug: string) => volumes.findIndex((v) => v.slug === slug), [volumes]);
  const at = idx(cur.v.slug);
  const pages = Math.ceil(volumes.length / PER_PAGE);
  const pageIdx = pick?.slug === cur.v.slug ? pick.p : Math.max(0, Math.floor(at / PER_PAGE));
  const shownVolumes = volumes.slice(pageIdx * PER_PAGE, (pageIdx + 1) * PER_PAGE);

  const load = useCallback((slug: string) => {
    let p = cache.current.get(slug);
    if (!p) {
      p = fetch(`/api/cilt/${slug}`)
        .then((r) => (r.ok ? (r.json() as Promise<Detail>) : null))
        .catch(() => null);
      cache.current.set(slug, p);
      p.then((d) => {
        if (!d) cache.current.delete(slug);
      });
    }
    return p;
  }, []);

  const go = useCallback(
    async (slug: string) => {
      if (loading || slug === cur.v.slug) return;
      setLoading(slug);
      const to = await load(slug);
      setLoading(null);
      if (!to) {
        location.href = `/manga/${slug}`;
        return;
      }
      history.replaceState(history.state, "", `/manga/${slug}`);
      document.title = `${volumeName(series.title, to.v.number, to.v.label)} en ucuz fiyat | Mangastik`;
      setCur(to);
    },
    [cur.v.slug, load, loading, series.title],
  );

  // Bayat fiyatları arka planda tazele.
  useEffect(() => {
    let on = true;
    const slug = cur.v.slug;
    const stale =
      cur.checked === null ||
      Date.now() - cur.checked > 20 * 60_000 ||
      cur.offers.some((o) => Date.now() - Number(o.lastSeen) * 1000 > 20 * 60_000);
    if (!stale) {
      setLive(null);
      return;
    }
    setLive("checking");
    fetch(`/api/cilt/${slug}`, { method: "POST" })
      .then((r) => r.json())
      .then((r: { detail: Detail | null }) => {
        if (!on) return;
        setLive("done");
        if (r.detail) {
          cache.current.set(slug, Promise.resolve(r.detail));
          setCur((c) => (c.v.slug === slug ? r.detail! : c));
        }
      })
      .catch(() => on && setLive(null));
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur.v.slug]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches("input, textarea, select") || e.altKey || e.ctrlKey || e.metaKey) return;
      const next = e.key === "ArrowRight" ? volumes[at + 1] : e.key === "ArrowLeft" ? volumes[at - 1] : null;
      if (next) go(next.slug);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [at, go, volumes]);

  const best = cur.offers.find((o) => o.inStock);
  const time = useMemo(
    () =>
      cur.checked
        ? new Intl.DateTimeFormat("tr-TR", {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "Europe/Istanbul",
          }).format(cur.checked)
        : null,
    [cur.checked],
  );
  const owned = api.mine?.owned;
  const bestShip = best ? shippingLabel(best.shipping) : null;

  return (
    <div aria-busy={!!loading} className="space-y-4 md:space-y-5">
      {/* Üst Yol Haritası & Önceki/Sonraki Cilt */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted md:text-sm">
        <nav aria-label="Konum" className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Link href="/" className="hover:text-accent2">Ana sayfa</Link>
          <span>/</span>
          <Link href="/manga" className="hover:text-accent2">Seriler</Link>
          <span>/</span>
          <Link href={`/seri/${series.slug}`} className="truncate hover:text-accent2">{shortTitle(series.title)}</Link>
          {cur.v.number > 0 && (
            <>
              <span>/</span>
              <span className="font-semibold text-ink">{volumeShort(cur.v.number, cur.v.label)}</span>
            </>
          )}
        </nav>

        {volumes.length > 1 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={at <= 0 || !!loading}
              onClick={() => at > 0 && go(volumes[at - 1].slug)}
              className="glass-btn rounded-full px-3 py-1 text-xs"
            >
              ‹ Önceki cilt
            </button>
            <button
              type="button"
              disabled={at < 0 || at >= volumes.length - 1 || !!loading}
              onClick={() => at >= 0 && at < volumes.length - 1 && go(volumes[at + 1].slug)}
              className="glass-btn rounded-full px-3 py-1 text-xs"
            >
              Sonraki cilt ›
            </button>
          </div>
        )}
      </div>

      {/* ÜST CİLT GEÇİŞ ŞERİDİ — PC'de tam ekrana sığması için yukarı taşındı, mobilde yatay kaydırılabilir */}
      {volumes.length > 1 && (
        <section aria-label="Diğer ciltlere geçiş" className="glass px-3.5 py-2.5 md:px-4 md:py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold tracking-wide text-muted uppercase">
                Ciltler ({volumes.length})
              </span>
              {pages > 1 && (
                <div className="flex items-center gap-1 text-xs">
                  <button
                    type="button"
                    disabled={pageIdx === 0}
                    onClick={() => setPick({ slug: cur.v.slug, p: pageIdx - 1 })}
                    className="glass-btn h-6 w-6 rounded-full p-0 text-xs"
                    aria-label="Önceki cilt sayfası"
                  >
                    ‹
                  </button>
                  <span className="px-1 text-[11px] text-muted">{pageIdx + 1}/{pages}</span>
                  <button
                    type="button"
                    disabled={pageIdx === pages - 1}
                    onClick={() => setPick({ slug: cur.v.slug, p: pageIdx + 1 })}
                    className="glass-btn h-6 w-6 rounded-full p-0 text-xs"
                    aria-label="Sonraki cilt sayfası"
                  >
                    ›
                  </button>
                </div>
              )}
            </div>
            <Link href={`/seri/${series.slug}`} className="glass-btn rounded-full px-3 py-1 text-xs text-accent2">
              Seriyi en ucuza tamamla →
            </Link>
          </div>

          <ul className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-0.5 md:flex-wrap md:overflow-visible">
            {shownVolumes.map((v) => (
              <li key={v.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => go(v.slug)}
                  onMouseEnter={() => load(v.slug)}
                  aria-current={v.slug === cur.v.slug ? "true" : undefined}
                  title={`${volumeShort(v.number, v.label)}: ${v.price === null ? "stokta yok" : formatPrice(v.price)}`}
                  className={`chip ${v.price === null ? "chip-out" : ""} ${owned?.includes(v.id) ? "chip-own" : ""} ${v.slug === loading ? "opacity-50" : ""}`}
                >
                  {v.label ?? (v.number || "•")}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ANA İLK EKRAN ALANI: PC'de kompakt 2 sütun, Mobilde Akakçe tarzı özet + mağaza tablosu */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-5">
        {/* SOL SÜTUN: Kapak + Künye (PC'de kompakt, mobilde yan yana kapak+başlık) */}
        <section className="glass p-4 sm:p-5">
          <div className="flex gap-3.5 sm:gap-4 lg:flex-col">
            <div className="w-28 shrink-0 overflow-hidden rounded-xl shadow-md sm:w-36 lg:mx-auto lg:w-48">
              <Cover
                key={cur.v.id}
                title={cur.v.seriesTitle}
                number={cur.v.number}
                url={cur.v.coverUrl}
                sizes="(max-width: 640px) 112px, (max-width: 1024px) 150px, 210px"
                priority
                out={cur.v.price === null}
                borrowed={cur.v.borrowed}
              />
            </div>

            <div className="min-w-0 flex-1">
              <h1 className="font-display text-xl leading-tight font-bold sm:text-2xl">{shortTitle(series.title)}</h1>
              {cur.v.number > 0 && (
                <p className="mt-0.5 text-sm font-bold text-accent2 sm:text-base">
                  {volumeShort(cur.v.number, cur.v.label)}
                </p>
              )}

              <dl className="mt-2.5 space-y-1 text-xs sm:text-sm">
                {series.author && (
                  <div className="flex gap-2">
                    <dt className="w-16 shrink-0 text-muted">Yazar</dt>
                    <dd className="truncate font-medium">{series.author}</dd>
                  </div>
                )}
                <div className="flex gap-2">
                  <dt className="w-16 shrink-0 text-muted">Yayınevi</dt>
                  <dd className="truncate">
                    <Link href={`/yayinevi/${series.publisherSlug}`} className="book-a">{series.publisher}</Link>
                  </dd>
                </div>
                {series.genres.length > 0 && (
                  <div className="flex gap-2">
                    <dt className="w-16 shrink-0 text-muted">Tür</dt>
                    <dd className="line-clamp-1">{series.genres.join(", ")}</dd>
                  </div>
                )}
                {cur.v.isbn && (
                  <div className="hidden gap-2 sm:flex">
                    <dt className="w-16 shrink-0 text-muted">ISBN</dt>
                    <dd className="font-mono text-xs">{cur.v.isbn}</dd>
                  </div>
                )}
                {cur.v.releaseDate && (
                  <div className="hidden gap-2 sm:flex">
                    <dt className="w-16 shrink-0 text-muted">Baskı</dt>
                    <dd>
                      {new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeZone: "UTC" }).format(
                        new Date(`${cur.v.releaseDate}T00:00:00Z`),
                      )}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>

          <p className="mt-3 hidden border-t border-line pt-3 text-xs leading-relaxed text-muted lg:block">
            {series.summary}
          </p>

          {series.animeResumeVolume && (
            <div className="mt-3 rounded-xl border border-line bg-bg/55 p-3 text-xs leading-relaxed">
              <p className="font-semibold text-ink">Anime sonrası nereden devam etmeli?</p>
              <p className="mt-0.5 text-muted">
                {series.animeNote || `Anime sonrası ${series.animeResumeVolume}. ciltten devam edebilirsin.`}
              </p>
              <Link href={`/seri/${series.slug}?basla=${series.animeResumeVolume}`} className="book-a mt-1 inline-block">
                {series.animeResumeVolume}. ciltten en ucuza tamamla →
              </Link>
            </div>
          )}
        </section>

        {/* SAĞ SÜTUN: En Ucuz Fiyat + Dış Kutulu Aksiyon Butonları + Logolu & Parlayan Mağaza Listesi */}
        <div className="space-y-4">
          <section className="glass-strong p-4 sm:p-5">
            {best ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                    <StoreLogo slug={best.storeSlug} name={best.store} size="sm" />
                    <span className="text-muted">En ucuz · <b className="text-ink">{best.store}</b></span>
                    {cur.v.isPreorder && (
                      <span className="rounded-full bg-amber-400/95 px-2.5 py-0.5 text-[10px] font-bold text-stone-950">
                        Ön Sipariş
                      </span>
                    )}
                    {cur.v.isNew && (
                      <span className="rounded-full bg-[#b45309] px-2.5 py-0.5 text-[10px] font-bold text-white">
                        Yeni
                      </span>
                    )}
                    {cur.v.realDropPct >= 5 && (
                      <span className="rounded-full bg-[#15803d] px-2.5 py-0.5 text-[10px] font-bold text-white">
                        Gerçek İndirim -%{cur.v.realDropPct}
                      </span>
                    )}
                    {cur.v.restocked && (
                      <span className="rounded-full bg-[#1d4ed8] px-2.5 py-0.5 text-[10px] font-bold text-white">
                        Stoka geri döndü
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5">
                    <p className="font-mono text-3xl font-bold tracking-tight text-price sm:text-4xl">
                      {formatPrice(best.price)}
                    </p>
                    {bestShip && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          bestShip.free
                            ? "bg-emerald-600/15 text-emerald-800 dark:text-emerald-300"
                            : "bg-black/6 text-muted dark:bg-white/10"
                        }`}
                      >
                        {bestShip.text}
                      </span>
                    )}
                  </div>

                  {best.pct > 0 && best.listPrice && (
                    <p className="mt-0.5 text-xs text-muted">
                      Liste fiyatı <s>{formatPrice(best.listPrice)}</s>
                    </p>
                  )}
                </div>

                <a
                  href={`/git/${best.id}`}
                  target="_blank"
                  rel="sponsored nofollow noopener"
                  className="btn-primary w-full px-5 py-2.5 text-sm sm:w-auto"
                >
                  En ucuz mağazaya git ↗
                </a>
              </div>
            ) : (
              <div>
                <p className="font-display text-xl font-bold sm:text-2xl">
                  {cur.v.isPreorder ? "Ön sipariş / stok bekleniyor" : "Şu anda hiçbir mağazada stokta yok"}
                </p>
                {cur.v.oop && (
                  <p className="mt-1 text-xs text-muted sm:text-sm">
                    Baskısı tükenmiş olabilir (30+ gündür stoksuz). Aşağıdan stok alarmı kurarak stoka döndüğünde haberdar olabilirsin.
                  </p>
                )}
              </div>
            )}

            <div className="mt-4 border-t border-line pt-3.5">
              <BookActions key={cur.v.id} volumeId={cur.v.id} slug={cur.v.slug} best={best?.price ?? null} api={api} />
            </div>
          </section>

          {/* MAĞAZA KARŞILAŞTIRMA LİSTESİ: Logolu, Kargo Dahil/Hariç etiketli, En Ucuz Parlayan */}
          <section className="glass p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-semibold sm:text-xl">
                Mağaza fiyatları ({cur.offers.filter((o) => o.inStock).length} stokta)
              </h2>
              <p className="text-[11px] text-muted sm:text-xs" aria-live="polite">
                {live === "checking"
                  ? "Fiyatlar kontrol ediliyor…"
                  : time && `Son kontrol: ${time}`}
              </p>
            </div>

            <ul className="stores">
              {cur.offers.map((o) => {
                const isBest = Boolean(best && o.id === best.id && o.inStock);
                const ship = shippingLabel(o.shipping);
                return (
                  <li
                    key={o.id}
                    className={`${!o.inStock ? "out" : ""} ${isBest ? "store-best-glow" : ""}`}
                  >
                    <a
                      href={`/git/${o.id}`}
                      target="_blank"
                      rel="sponsored nofollow noopener"
                      aria-label={`${o.store}: ${formatPrice(o.price)}${o.inStock ? `, ${ship.text}` : ", stokta yok"}. Mağazaya git`}
                      className="flex items-center justify-between gap-2.5 px-3 py-2.5 sm:px-3.5 sm:py-3"
                    >
                      {/* Sol: Mağaza Logosu + Adı + En Ucuz + Kargo bilgisi */}
                      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                        <StoreLogo slug={o.storeSlug} name={o.store} size="md" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-ink sm:text-[0.95rem]">
                              {o.store}
                            </span>
                            {isBest && (
                              <span className="rounded-full bg-[#15803d] px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                                ★ En Ucuz
                              </span>
                            )}
                            {o.isPreorder && (
                              <span className="rounded-full bg-amber-400/90 px-2 py-0.5 text-[10px] font-bold text-stone-950">
                                Ön Sipariş
                              </span>
                            )}
                            {o.sponsored && (
                              <span className="rounded-full bg-amber-300/90 px-2 py-0.5 text-[10px] font-bold text-stone-900">
                                Sponsorlu
                              </span>
                            )}
                          </div>
                          <p
                            className={`mt-0.5 text-[11px] font-medium sm:text-xs ${
                              !o.inStock
                                ? "text-muted"
                                : ship.free
                                  ? "text-drop"
                                  : "text-muted"
                            }`}
                          >
                            {!o.inStock ? "Stokta yok" : ship.text}
                          </p>
                        </div>
                      </div>

                      {/* Sağ: Fiyat + Mağazaya Git cam kutusu */}
                      <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
                        <div className="text-right">
                          <span className={`block font-mono text-base font-bold tabular-nums sm:text-lg ${isBest ? "text-drop" : "text-ink"}`}>
                            {formatPrice(o.price)}
                          </span>
                          {o.inStock && o.pct > 0 && o.listPrice && (
                            <span className="hidden text-[11px] text-muted sm:inline">
                              <s>{formatPrice(o.listPrice)}</s>
                            </span>
                          )}
                        </div>
                        <span
                          aria-hidden
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            isBest
                              ? "bg-[#15803d] text-white"
                              : "border border-line bg-bg/60 text-accent2"
                          }`}
                        >
                          Git ›
                        </span>
                      </div>
                    </a>
                  </li>
                );
              })}
              {!cur.offers.length && (
                <li className="px-3 py-4 text-sm text-muted">Bu cildi satan mağaza kaydı henüz bulunamadı.</li>
              )}
            </ul>
            <p className="mt-2.5 text-[11px] text-muted">
              Fiyatlar mağazalardan otomatik kontrol edilir. Kargo ücretleri ve ücretsiz kargo eşikleri mağaza sepet tutarına göre değişebilir.
            </p>
          </section>

          <MarketplaceLinks
            links={cur.marketplaceLinks ?? []}
            subject={volumeName(series.title, cur.v.number, cur.v.label)}
            outOfStock={!best}
          />
        </div>
      </div>

      {/* Fiyat Geçmişi Grafiği + Mobil Özet */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)]">
        <section className="glass p-4 sm:p-5">
          <h2 className="mb-3 font-display text-lg font-semibold sm:text-xl">Fiyat geçmişi</h2>
          <PriceChart key={cur.v.id} points={cur.points} stores={cur.stores} now={cur.now} />
        </section>
        <p className="glass p-4 text-xs leading-relaxed text-muted lg:hidden">
          {series.summary}
        </p>
      </div>
    </div>
  );
}
