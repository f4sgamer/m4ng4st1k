"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Detail } from "@/lib/detail";
import type { Mine } from "@/lib/mine";
import { shortTitle } from "@/lib/shelf";
import { formatPrice, volumeName, volumeShort } from "@/lib/text";
import { BookActions } from "./BookActions";
import { Cover } from "./Cover";
import { MarketplaceLinks, trackDirectClick } from "./MarketplaceLinks";
import { PageBand } from "./PageBand";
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

// Mağaza satırı: mobilde iki katman (üstte logo + ad/rozetler, altta fiyat + Git), sm ve üstünde tek satır.
// Dar ekranda tek satıra sıkıştırmak mağaza adını "Ki…" diye kesiyor, rozetleri fiyatın üstüne bindiriyordu.
const STORE_ROW = "flex flex-col gap-2.5 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-4";
const STORE_LEFT = "flex min-w-0 items-center gap-3 sm:flex-1";
const STORE_RIGHT =
  "flex items-center justify-between gap-3 border-t border-dashed border-[var(--mag-border)] pt-2.5 sm:ml-auto sm:shrink-0 sm:justify-end sm:border-t-0 sm:pt-0";

function shippingLabel(n: number | null): { text: string; free: boolean } {
  if (n === 0) return { text: "Kargo dahil (Ücretsiz)", free: true };
  if (n !== null && n > 0) return { text: `Kargo hariç (+${formatPrice(n)})`, free: false };
  return { text: "Kargo hariç", free: false };
}

/**
 * Ürün sayfası — Haftalık Manga Dergisi düzeni:
 * - Üstte sarı dergi konum ve cilt seçici şeridi.
 * - Beyaz gövdede keskin çerçeveli kapak, dev Dela Gothic One en ucuz fiyat ve çizgili mağaza karşılaştırması.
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

  const isAmazonOffer = (o: { storeSlug: string; store: string }) =>
    o.storeSlug.includes("amazon") || o.store.toLocaleLowerCase("tr-TR").includes("amazon");
  const amazonOffer = cur.offers.find(isAmazonOffer) ?? null;
  const amazonLink = (cur.marketplaceLinks ?? []).find((m) => m.slug === "amazon-tr") ?? null;
  const otherOffers = amazonOffer ? cur.offers.filter((o) => o.id !== amazonOffer.id) : cur.offers;
  const otherMarketplaceLinks = (cur.marketplaceLinks ?? []).filter((m) => m.slug !== "amazon-tr");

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
  const amazonShip = amazonOffer ? shippingLabel(amazonOffer.shipping) : null;
  const inStockCount = cur.offers.filter((o) => o.inStock).length + (!amazonOffer && amazonLink ? 1 : 0);
  const subjectName = volumeName(series.title, cur.v.number, cur.v.label);

  return (
    <div aria-busy={!!loading}>
      {/* ÜST SARI DERGİ ŞERİDİ: Konum + Önceki/Sonraki + Cilt Geçiş Çipleri */}
      <section className="mag-subhero mag-yl !py-4" aria-label="Cilt gezinme">
        <div className="mag-in space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <nav aria-label="Konum" className="mag-crumb min-w-0">
              <Link href="/">Ana sayfa</Link>
              <span aria-hidden>/</span>
              <Link href="/manga">Seriler</Link>
              <span aria-hidden>/</span>
              <Link href={`/seri/${series.slug}`} className="truncate">{shortTitle(series.title)}</Link>
              {cur.v.number > 0 && (
                <>
                  <span aria-hidden>/</span>
                  <span className="font-extrabold">{volumeShort(cur.v.number, cur.v.label)}</span>
                </>
              )}
            </nav>

            {volumes.length > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={at <= 0 || !!loading}
                  onClick={() => at > 0 && go(volumes[at - 1].slug)}
                  className="glass-btn px-3 text-xs"
                >
                  ‹ Önceki
                </button>
                <button
                  type="button"
                  disabled={at < 0 || at >= volumes.length - 1 || !!loading}
                  onClick={() => at >= 0 && at < volumes.length - 1 && go(volumes[at + 1].slug)}
                  className="glass-btn px-3 text-xs"
                >
                  Sonraki ›
                </button>
              </div>
            )}
          </div>

          {volumes.length > 1 && (
            <div className="border-t-2 border-current/25 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold tracking-wide uppercase">
                    Ciltler ({volumes.length})
                  </span>
                  {pages > 1 && (
                    <div className="flex items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        disabled={pageIdx === 0}
                        onClick={() => setPick({ slug: cur.v.slug, p: pageIdx - 1 })}
                        className="glass-btn h-10 w-10 p-0 text-sm"
                        aria-label="Önceki cilt sayfası"
                      >
                        ‹
                      </button>
                      <span className="px-1 text-xs font-extrabold">{pageIdx + 1}/{pages}</span>
                      <button
                        type="button"
                        disabled={pageIdx === pages - 1}
                        onClick={() => setPick({ slug: cur.v.slug, p: pageIdx + 1 })}
                        className="glass-btn h-10 w-10 p-0 text-sm"
                        aria-label="Sonraki cilt sayfası"
                      >
                        ›
                      </button>
                    </div>
                  )}
                </div>
                <Link href={`/seri/${series.slug}`} className="btn-primary text-xs">
                  Seriyi en ucuza tamamla →
                </Link>
              </div>

              <ul className="no-scrollbar mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5 md:flex-wrap md:overflow-visible">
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
                      {v.label && /[a-zçğıöşü]/i.test(v.label) ? "Set" : v.label ?? (v.number || "•")}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* ANA BEYAZ KÂĞIT ÜRÜN SAHNESİ */}
      <PageBand tone="wh" innerClassName="space-y-6">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-6">
          {/* SOL SÜTUN: Kapak + Künye */}
          <section className="mag-panel p-4 sm:p-5">
            <div className="flex gap-4 lg:flex-col">
              <div className="mag-cv w-28 shrink-0 sm:w-36 lg:mx-auto lg:w-52">
                <Cover
                  key={cur.v.id}
                  title={cur.v.seriesTitle}
                  number={cur.v.number}
                  url={cur.v.coverUrl}
                  fillContainer
                  sizes="(max-width: 640px) 112px, (max-width: 1024px) 150px, 210px"
                  priority
                  out={cur.v.price === null}
                  borrowed={cur.v.borrowed}
                />
              </div>

              <div className="min-w-0 flex-1">
                <h1 className="font-display text-xl leading-tight sm:text-2xl">
                  {shortTitle(series.title)}
                  {/* Blok span görsel olarak alt satırda; metin olarak (Google, ekran okuyucu) başlık "Seri 4. Cilt" okunsun. */}
                  {cur.v.number > 0 && " "}
                  {cur.v.number > 0 && (
                    <span className="mt-1 block font-sans text-sm font-extrabold text-accent2 sm:text-base">
                      {volumeShort(cur.v.number, cur.v.label)}
                    </span>
                  )}
                </h1>

                <dl className="mt-3 space-y-1.5 border-t-2 border-[var(--mag-border)] pt-3 text-xs sm:text-sm">
                  {series.author && (
                    <div className="flex gap-2">
                      <dt className="w-16 shrink-0 font-bold text-muted">Yazar</dt>
                      <dd className="truncate font-bold">{series.author}</dd>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <dt className="w-16 shrink-0 font-bold text-muted">Yayınevi</dt>
                    <dd className="truncate">
                      <Link href={`/yayinevi/${series.publisherSlug}`} className="book-a">{series.publisher}</Link>
                    </dd>
                  </div>
                  {series.genres.length > 0 && (
                    <div className="flex gap-2">
                      <dt className="w-16 shrink-0 font-bold text-muted">Tür</dt>
                      <dd className="line-clamp-1 font-medium">{series.genres.join(", ")}</dd>
                    </div>
                  )}
                  {cur.v.isbn && (
                    <div className="hidden gap-2 sm:flex">
                      <dt className="w-16 shrink-0 font-bold text-muted">ISBN</dt>
                      <dd className="font-mono text-xs">{cur.v.isbn}</dd>
                    </div>
                  )}
                  {cur.v.releaseDate && (
                    <div className="hidden gap-2 sm:flex">
                      <dt className="w-16 shrink-0 font-bold text-muted">Baskı</dt>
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

            <p className="mt-4 hidden border-t-2 border-line pt-3.5 text-xs leading-relaxed text-muted lg:block">
              {series.summary}
            </p>

            {(series.animeNote || series.animeResumeVolume) && (() => {
              const maxTrVol = volumes.reduce((m, v) => Math.max(m, v.number), 0);
              const noAnime = !series.animeResumeVolume && Boolean(series.animeNote && /animesi bulunamadı|anime uyarlaması bulun/i.test(series.animeNote));
              const hasResumeInTr = Boolean(series.animeResumeVolume && series.animeResumeVolume <= maxTrVol);
              if (noAnime) {
                return (
                  <div className="mt-4 border-2 border-line bg-bg p-3.5 text-xs leading-relaxed text-muted">
                    <p className="font-extrabold text-ink">Anime uyarlaması</p>
                    <p className="mt-1 whitespace-pre-line">{series.animeNote}</p>
                  </div>
                );
              }
              return (
                <div className="mt-4 border-2 border-[var(--mag-yl-ink)] bg-[var(--mag-yl-bg)] p-3.5 text-xs leading-relaxed text-[var(--mag-yl-ink)]">
                  <p className="font-extrabold">Anime sonrası nereden devam etmeli?</p>
                  <p className="mt-1 whitespace-pre-line opacity-95">
                    {series.animeNote || `Anime sonrası ${series.animeResumeVolume}. ciltten devam edebilirsin.`}
                  </p>
                  {hasResumeInTr && series.animeResumeVolume ? (
                    <Link
                      href={`/seri/${series.slug}?basla=${series.animeResumeVolume}`}
                      className="mt-2 inline-block font-extrabold underline decoration-2 underline-offset-3"
                    >
                      {series.animeResumeVolume}. ciltten en ucuza tamamla →
                    </Link>
                  ) : series.animeResumeVolume && maxTrVol > 0 ? (
                    <p className="mt-1.5 font-bold opacity-85">
                      Devam: {series.animeResumeVolume}. cilt (Türkiye baskısı şu an {maxTrVol}. ciltte).
                    </p>
                  ) : null}
                </div>
              );
            })()}
          </section>

          {/* SAĞ SÜTUN: Amazon Avantajlı Fiyat (En Üstte) + Fiyat Özeti + Mağaza Listesi */}
          <div className="space-y-5">
            <section className="mag-panel-hard p-4 sm:p-6">
              {/* AMAZON HER ZAMAN EN ÜSTTE — FİYATI NE OLURSA OLSUN AVANTAJLI FİYAT */}
              {(amazonOffer || amazonLink) && (
                <div className="mb-4 border-2 border-[var(--c-drop)] bg-[var(--best-bg)] p-3.5 sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                        <StoreLogo slug="amazon-tr" name="Amazon.com.tr" size="md" variant="full" />
                        <span className="mag-badge mag-badge-ok">★ Avantajlı Fiyat</span>
                      </div>

                      {amazonOffer ? (
                        <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
                          <p className="mag-price text-3xl text-drop sm:text-4xl">
                            {formatPrice(amazonOffer.price)}
                          </p>
                          {amazonShip && (
                            <span className={`mag-badge ${amazonShip.free ? "mag-badge-ok" : "mag-badge-muted"}`}>
                              {amazonShip.text}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="mt-2 flex flex-wrap items-baseline gap-2">
                          <p className="mag-price text-2xl text-drop sm:text-3xl">Avantajlı Fiyat</p>
                          <span className="text-xs font-semibold text-muted">Prime ile hızlı teslimat</span>
                        </div>
                      )}
                    </div>

                    {amazonOffer ? (
                      <a
                        href={`/git/${amazonOffer.id}`}
                        target="_blank"
                        rel="sponsored nofollow noopener"
                        className="btn-primary w-full px-6 text-sm sm:w-auto"
                      >
                        Amazon&apos;da Gör ↗
                      </a>
                    ) : amazonLink ? (
                      <a
                        href={amazonLink.href}
                        target="_blank"
                        rel="sponsored nofollow noopener"
                        onClick={() => trackDirectClick(amazonLink)}
                        className="btn-primary w-full px-6 text-sm sm:w-auto"
                      >
                        {amazonLink.directProduct ? "Amazon'da Ürüne Git ↗" : "Amazon'da Gör ↗"}
                      </a>
                    ) : null}
                  </div>
                </div>
              )}

              {best ? (
                (!amazonOffer || best.id !== amazonOffer.id) && (
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                        <StoreLogo slug={best.storeSlug} name={best.store} size="sm" />
                        <span className="text-muted">En ucuz · <b className="text-ink">{best.store}</b></span>
                        {cur.v.isPreorder && <span className="mag-badge mag-badge-preorder">Ön Sipariş</span>}
                        {cur.v.isNew && <span className="mag-badge mag-badge-new">Yeni</span>}
                        {cur.v.realDropPct >= 5 && (
                          <span className="mag-badge mag-badge-drop">Gerçek İndirim -%{cur.v.realDropPct}</span>
                        )}
                        {cur.v.restocked && <span className="mag-badge mag-badge-info">Stoka geri döndü</span>}
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-baseline gap-2.5">
                        <p className="mag-price text-3xl text-price sm:text-4xl">
                          {formatPrice(best.price)}
                        </p>
                        {bestShip && (
                          <span className={`mag-badge ${bestShip.free ? "mag-badge-ok" : "mag-badge-muted"}`}>
                            {bestShip.text}
                          </span>
                        )}
                      </div>

                      {best.pct > 0 && best.listPrice && (
                        <p className="mt-1 text-xs font-medium text-muted">
                          Liste fiyatı <s>{formatPrice(best.listPrice)}</s>
                        </p>
                      )}
                    </div>

                    <a
                      href={`/git/${best.id}`}
                      target="_blank"
                      rel="sponsored nofollow noopener"
                      className={`${amazonOffer || amazonLink ? "glass-btn" : "btn-primary"} w-full px-6 text-sm sm:w-auto`}
                    >
                      Mağazaya git ↗
                    </a>
                  </div>
                )
              ) : (
                <div>
                  <p className="font-display text-xl sm:text-2xl">
                    {cur.v.isPreorder ? "Ön sipariş / stok bekleniyor" : "Diğer kitapçılarda şu an stokta yok"}
                  </p>
                  {cur.v.oop && (
                    <p className="mt-1.5 text-xs text-muted sm:text-sm">
                      Baskısı tükenmiş olabilir (30+ gündür stoksuz). Aşağıdan stok alarmı kurarak stoka döndüğünde haberdar olabilirsin.
                    </p>
                  )}
                </div>
              )}

              <div className="mt-4 border-t-2 border-[var(--mag-border)] pt-4">
                <BookActions key={cur.v.id} volumeId={cur.v.id} slug={cur.v.slug} best={best?.price ?? null} api={api} />
              </div>
            </section>

            {/* MAĞAZA KARŞILAŞTIRMA LİSTESİ (1. SIRADA HER ZAMAN AMAZON) */}
            <section className="mag-panel p-4 sm:p-5">
              <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-[var(--mag-border)] pb-2.5">
                <h2 className="font-display text-lg sm:text-xl">
                  Mağaza fiyatları ({inStockCount} stokta)
                </h2>
                <p className="text-xs font-medium text-muted" aria-live="polite">
                  {live === "checking"
                    ? "Fiyatlar kontrol ediliyor…"
                    : time && `Son kontrol: ${time}`}
                </p>
              </div>

              <ul className="stores">
                {/* 1. SIRA: AMAZON.COM.TR — FİYATI NE OLURSA OLSUN EN ÜSTTE */}
                {amazonOffer ? (
                  <li key={`amazon-offer-${amazonOffer.id}`} className="store-best-glow">
                    <a
                      href={`/git/${amazonOffer.id}`}
                      target="_blank"
                      rel="sponsored nofollow noopener"
                      aria-label={`Amazon.com.tr: Avantajlı fiyat ${formatPrice(amazonOffer.price)}. Mağazaya git`}
                      className={STORE_ROW}
                    >
                      <div className={STORE_LEFT}>
                        <StoreLogo slug="amazon-tr" name={amazonOffer.store} size="md" variant="full" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="mag-badge mag-badge-ok">★ Avantajlı Fiyat</span>
                            {amazonOffer.isPreorder && <span className="mag-badge mag-badge-preorder">Ön Sipariş</span>}
                          </div>
                          <p
                            className={`mt-0.5 text-xs font-semibold ${
                              amazonShip?.free ? "text-drop" : "text-muted"
                            }`}
                          >
                            {amazonShip?.text ?? "Prime ile hızlı teslimat"}
                          </p>
                        </div>
                      </div>

                      <div className={STORE_RIGHT}>
                        <div className="sm:text-right">
                          <span className="mag-price block text-lg text-drop sm:text-xl">
                            {formatPrice(amazonOffer.price)}
                          </span>
                          {amazonOffer.pct > 0 && amazonOffer.listPrice && (
                            <span className="block text-[11px] font-semibold text-muted">
                              <s>{formatPrice(amazonOffer.listPrice)}</s>
                            </span>
                          )}
                        </div>
                        <span
                          aria-hidden
                          className="inline-flex min-h-9 items-center border-2 border-[var(--c-drop)] bg-[var(--c-drop)] px-3 text-xs font-extrabold text-white dark:text-[#0b1f12]"
                        >
                          Git ›
                        </span>
                      </div>
                    </a>
                  </li>
                ) : amazonLink ? (
                  <li key="amazon-tr-top" className="store-best-glow">
                    <a
                      href={amazonLink.href}
                      target="_blank"
                      rel="sponsored nofollow noopener"
                      onClick={() => trackDirectClick(amazonLink)}
                      aria-label={`Amazon.com.tr üzerinde ${subjectName} avantajlı fiyatını gör`}
                      className={STORE_ROW}
                    >
                      <div className={STORE_LEFT}>
                        <StoreLogo slug="amazon-tr" name={amazonLink.name} size="md" variant="full" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="mag-badge mag-badge-ok">★ Avantajlı Fiyat</span>
                          </div>
                          <p className="mt-0.5 text-xs font-semibold text-drop">
                            Prime ile hızlı &amp; ücretsiz teslimat
                          </p>
                        </div>
                      </div>

                      <div className={STORE_RIGHT}>
                        <div className="sm:text-right">
                          <span className="mag-price block text-base text-drop sm:text-lg">
                            Avantajlı Fiyat
                          </span>
                        </div>
                        <span
                          aria-hidden
                          className="inline-flex min-h-9 items-center border-2 border-[var(--c-drop)] bg-[var(--c-drop)] px-3 text-xs font-extrabold text-white dark:text-[#0b1f12]"
                        >
                          {amazonLink.directProduct ? "Ürüne git ›" : "Git ›"}
                        </span>
                      </div>
                    </a>
                  </li>
                ) : null}

                {/* DİĞER MAĞAZALAR */}
                {otherOffers.map((o) => {
                  const isBest = Boolean(best && o.id === best.id && o.inStock);
                  const ship = shippingLabel(o.shipping);
                  return (
                    <li
                      key={o.id}
                      className={`${!o.inStock ? "out" : ""} ${isBest && !amazonOffer && !amazonLink ? "store-best-glow" : ""}`}
                    >
                      <a
                        href={`/git/${o.id}`}
                        target="_blank"
                        rel="sponsored nofollow noopener"
                        aria-label={`${o.store}: ${formatPrice(o.price)}${o.inStock ? `, ${ship.text}` : ", stokta yok"}. Mağazaya git`}
                        className={STORE_ROW}
                      >
                        <div className={STORE_LEFT}>
                          <StoreLogo slug={o.storeSlug} name={o.store} size="md" />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="break-words text-sm font-extrabold text-ink sm:text-[0.95rem]">
                                {o.store}
                              </span>
                              {isBest && <span className="mag-badge mag-badge-ok">En Ucuz</span>}
                              {o.isPreorder && <span className="mag-badge mag-badge-preorder">Ön Sipariş</span>}
                              {o.sponsored && <span className="mag-badge mag-badge-yl">Sponsorlu</span>}
                            </div>
                            <p
                              className={`mt-0.5 text-xs font-semibold ${
                                !o.inStock ? "text-muted" : ship.free ? "text-drop" : "text-muted"
                              }`}
                            >
                              {!o.inStock ? "Stokta yok" : ship.text}
                            </p>
                          </div>
                        </div>

                        <div className={STORE_RIGHT}>
                          <div className="sm:text-right">
                            <span className={`mag-price block text-lg sm:text-xl ${isBest ? "text-drop" : "text-ink"}`}>
                              {formatPrice(o.price)}
                            </span>
                            {o.inStock && o.pct > 0 && o.listPrice && (
                              <span className="block text-[11px] font-semibold text-muted">
                                <s>{formatPrice(o.listPrice)}</s>
                              </span>
                            )}
                          </div>
                          <span
                            aria-hidden
                            className="inline-flex min-h-9 items-center border-2 border-[var(--mag-border)] bg-bg px-3 text-xs font-extrabold text-ink"
                          >
                            Git ›
                          </span>
                        </div>
                      </a>
                    </li>
                  );
                })}
                {!otherOffers.length && !amazonOffer && !amazonLink && (
                  <li className="px-3 py-4 text-sm text-muted">Bu cildi satan mağaza kaydı henüz bulunamadı.</li>
                )}
              </ul>
              <p className="mt-3 text-xs text-muted">
                Fiyatlar mağazalardan otomatik kontrol edilir. Kargo ücretleri ve ücretsiz kargo eşikleri mağaza sepet tutarına göre değişebilir.
              </p>
            </section>

            <MarketplaceLinks
              links={otherMarketplaceLinks}
              subject={subjectName}
              outOfStock={!best}
            />
          </div>
        </div>

        {/* Fiyat Geçmişi Grafiği + Mobil Özet */}
        <div className="grid gap-5">
          <section className="mag-panel p-4 sm:p-5">
            <h2 className="mb-3.5 border-b-2 border-[var(--mag-border)] pb-2.5 font-display text-lg sm:text-xl">
              Fiyat geçmişi
            </h2>
            <PriceChart key={cur.v.id} points={cur.points} stores={cur.stores} now={cur.now} />
          </section>
          <p className="mag-panel p-4 text-xs leading-relaxed text-muted lg:hidden">
            {series.summary}
          </p>
        </div>
      </PageBand>
    </div>
  );
}
