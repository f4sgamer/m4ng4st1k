"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Detail } from "@/lib/detail";
import type { Mine } from "@/lib/mine";
import { shortTitle } from "@/lib/shelf";
import { formatPrice, volumeName, volumeShort } from "@/lib/text";
import { BookActions } from "./BookActions";
import { Cover } from "./Cover";
import { PriceChart } from "./PriceChart";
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

const PER_PAGE = 36;
const ship = (n: number | null) => (n === null ? null : n === 0 ? "Kargo bedava" : `+ ${formatPrice(n)} kargo`);

/**
 * Modern Liquid Glass fiyat karşılaştırma ve cilt seçici görünümü.
 * Yaprak çevirme gibi ağır 3D efektler yerine anlık geçiş, net mağaza tablosu ve grafik sunar.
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

  return (
    <div aria-busy={!!loading} className="space-y-6">
      {/* Üst yol haritası ve önceki/sonraki cilt kontrolü */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
        <nav aria-label="Konum" className="flex flex-wrap items-center gap-1.5">
          <Link href="/" className="hover:text-accent2">Ana sayfa</Link>
          <span>/</span>
          <Link href="/manga" className="hover:text-accent2">Seriler</Link>
          <span>/</span>
          <Link href={`/seri/${series.slug}`} className="hover:text-accent2">{shortTitle(series.title)}</Link>
          {cur.v.number > 0 && (
            <>
              <span>/</span>
              <span className="font-medium text-ink">{volumeShort(cur.v.number, cur.v.label)}</span>
            </>
          )}
        </nav>

        {volumes.length > 1 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={at <= 0 || !!loading}
              onClick={() => at > 0 && go(volumes[at - 1].slug)}
              className="glass-pill px-3 py-1 text-xs font-semibold disabled:opacity-40"
            >
              ‹ Önceki cilt
            </button>
            <button
              type="button"
              disabled={at < 0 || at >= volumes.length - 1 || !!loading}
              onClick={() => at >= 0 && at < volumes.length - 1 && go(volumes[at + 1].slug)}
              className="glass-pill px-3 py-1 text-xs font-semibold disabled:opacity-40"
            >
              Sonraki cilt ›
            </button>
          </div>
        )}
      </div>

      {/* Ana 2 sütunlu yerleşim */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-start">
        {/* Sol Sütun: Kapak + Künye + Cilt Seçici */}
        <section className="glass p-5 sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row lg:flex-col">
            <div className="mx-auto w-48 shrink-0 overflow-hidden rounded-2xl shadow-md sm:mx-0 sm:w-44 lg:w-full lg:max-w-[15rem]">
              <Cover
                key={cur.v.id}
                title={cur.v.seriesTitle}
                number={cur.v.number}
                url={cur.v.coverUrl}
                sizes="(max-width: 1024px) 200px, 260px"
                priority
                out={cur.v.price === null}
                borrowed={cur.v.borrowed}
              />
            </div>

            <div className="min-w-0 flex-1">
              <h1 className="font-display text-2xl leading-tight font-bold sm:text-3xl">{shortTitle(series.title)}</h1>
              {cur.v.number > 0 && (
                <p className="mt-1 text-base font-semibold text-accent2">{volumeShort(cur.v.number, cur.v.label)}</p>
              )}

              <dl className="mt-4 space-y-1.5 text-sm">
                {series.author && (
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-muted">Yazar</dt>
                    <dd className="font-medium">{series.author}</dd>
                  </div>
                )}
                <div className="flex gap-2">
                  <dt className="w-20 shrink-0 text-muted">Yayınevi</dt>
                  <dd>
                    <Link href={`/yayinevi/${series.publisherSlug}`} className="book-a">{series.publisher}</Link>
                  </dd>
                </div>
                {series.genres.length > 0 && (
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-muted">Tür</dt>
                    <dd>{series.genres.join(", ")}</dd>
                  </div>
                )}
                {cur.v.isbn && (
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-muted">ISBN</dt>
                    <dd className="font-mono text-xs">{cur.v.isbn}</dd>
                  </div>
                )}
                {cur.v.releaseDate && (
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-muted">Baskı</dt>
                    <dd>
                      {new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeZone: "UTC" }).format(
                        new Date(`${cur.v.releaseDate}T00:00:00Z`),
                      )}
                    </dd>
                  </div>
                )}
                {series.jpVolumes && (
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-muted">Durum</dt>
                    <dd>
                      TR {volumes.length} cilt · JP {series.jpVolumes} cilt (
                      {series.jpStatus === "completed" ? "tamamlandı" : series.jpStatus === "hiatus" ? "ara verdi" : "sürüyor"})
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>

          <p className="mt-4 border-t border-line pt-4 text-sm leading-relaxed text-muted">
            {series.summary}
            {series.completed && " Orijinal seri tamamlandı."}
          </p>

          {series.animeResumeVolume && (
            <div className="mt-4 rounded-2xl border border-line bg-bg/60 p-3.5 text-xs leading-relaxed">
              <p className="font-semibold text-ink">Anime sonrası nereden devam etmeli?</p>
              <p className="mt-1 text-muted">
                {series.animeNote || `Anime sonrası ${series.animeResumeVolume}. ciltten devam edebilirsin.`}
              </p>
              <Link href={`/seri/${series.slug}?basla=${series.animeResumeVolume}`} className="book-a mt-1.5 inline-block">
                {series.animeResumeVolume}. ciltten en ucuza tamamla →
              </Link>
            </div>
          )}

          {/* Cilt Seçici */}
          <div className="mt-5 border-t border-line pt-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold tracking-wide text-muted uppercase">
                {volumes.length === 1 ? "Tek cilt" : `Ciltler (${volumes.length})`}
              </h2>
              <div className="flex items-center gap-2 text-xs">
                {pages > 1 && (
                  <>
                    <button
                      type="button"
                      disabled={pageIdx === 0}
                      onClick={() => setPick({ slug: cur.v.slug, p: pageIdx - 1 })}
                      className="glass-pill px-2 py-0.5 disabled:opacity-40"
                      aria-label="Önceki cilt sayfası"
                    >
                      ‹
                    </button>
                    <span className="text-muted">{pageIdx + 1}/{pages}</span>
                    <button
                      type="button"
                      disabled={pageIdx === pages - 1}
                      onClick={() => setPick({ slug: cur.v.slug, p: pageIdx + 1 })}
                      className="glass-pill px-2 py-0.5 disabled:opacity-40"
                      aria-label="Sonraki cilt sayfası"
                    >
                      ›
                    </button>
                  </>
                )}
                {volumes.length > 1 && (
                  <Link href={`/seri/${series.slug}`} className="book-a">
                    Seriyi tamamla →
                  </Link>
                )}
              </div>
            </div>
            <ul className="chips">
              {shownVolumes.map((v) => (
                <li key={v.id}>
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
          </div>
        </section>

        {/* Sağ Sütun: En Ucuz Fiyat + Mağaza Tablosu + Grafik */}
        <div className="space-y-5">
          <section className="glass-strong p-5 sm:p-6">
            {best ? (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
                    <span>En ucuz · {best.store}</span>
                    {cur.v.isAllTimeLow && (
                      <span className="rounded-full bg-[#15803d] px-2.5 py-0.5 text-[11px] font-bold text-white">
                        Tüm zamanların en düşüğü
                      </span>
                    )}
                    {!cur.v.isAllTimeLow && cur.v.isLow90d && (
                      <span className="rounded-full bg-[#15803d] px-2.5 py-0.5 text-[11px] font-bold text-white">
                        Son 90 günün en düşüğü
                      </span>
                    )}
                    {cur.v.restocked && (
                      <span className="rounded-full bg-[#1d4ed8] px-2.5 py-0.5 text-[11px] font-bold text-white">
                        Stoka geri döndü
                      </span>
                    )}
                  </div>
                  <p className="mt-1 font-mono text-4xl font-bold tracking-tight text-price">
                    {formatPrice(best.price)}
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    {best.pct > 0 && (
                      <>
                        <s>{formatPrice(best.listPrice!)}</s> yerine{" "}
                        <b className="text-drop">%{best.pct} indirimli</b>
                      </>
                    )}
                    {best.pct > 0 && ship(best.shipping) && " · "}
                    {ship(best.shipping)}
                  </p>
                </div>

                <a
                  href={`/git/${best.id}`}
                  target="_blank"
                  rel="sponsored nofollow noopener"
                  className="btn-primary px-6 py-3 text-sm"
                >
                  Mağazaya git ↗
                </a>
              </div>
            ) : (
              <div>
                <p className="font-display text-2xl font-bold">Şu anda hiçbir mağazada stokta yok</p>
                {cur.v.oop && (
                  <p className="mt-1.5 text-sm text-muted">
                    Baskısı tükenmiş olabilir (30+ gündür stoksuz). Aşağıdan stok alarmı kurarak stoka döndüğünde haberdar olabilirsin.
                  </p>
                )}
              </div>
            )}

            <div className="mt-5 border-t border-line pt-4">
              <BookActions key={cur.v.id} volumeId={cur.v.id} slug={cur.v.slug} best={best?.price ?? null} api={api} />
            </div>
          </section>

          {/* Mağaza Karşılaştırma Listesi */}
          <section className="glass p-5 sm:p-6">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-xl font-semibold">
                Mağaza fiyatları ({cur.offers.filter((o) => o.inStock).length} stokta)
              </h2>
              <p className="text-xs text-muted" aria-live="polite">
                {live === "checking"
                  ? "Fiyatlar mağazalardan kontrol ediliyor…"
                  : time && `Son kontrol: ${time}`}
              </p>
            </div>

            <ul className="stores">
              {cur.offers.map((o) => (
                <li key={o.id} className={o.inStock ? "" : "out"}>
                  <a
                    href={`/git/${o.id}`}
                    target="_blank"
                    rel="sponsored nofollow noopener"
                    aria-label={`${o.store}: ${formatPrice(o.price)}${o.inStock ? "" : ", stokta yok"}. Mağazaya git`}
                  >
                    <span className="s-name">
                      {o.store}
                      {o.sponsored && (
                        <span className="ml-2 rounded-full bg-amber-300/90 px-2 py-0.5 text-[10px] font-bold text-stone-900">
                          Sponsorlu
                        </span>
                      )}
                    </span>
                    <span className="s-note">{!o.inStock ? "Stokta yok" : ship(o.shipping)}</span>
                    {o.inStock && o.pct > 0 ? <span className="s-off">%{o.pct}</span> : <span />}
                    <span className="s-list">{o.inStock && o.pct > 0 && <s>{formatPrice(o.listPrice!)}</s>}</span>
                    <span className="s-price">{formatPrice(o.price)}</span>
                    <span aria-hidden className="s-go">Git ›</span>
                  </a>
                </li>
              ))}
              {!cur.offers.length && (
                <li className="py-4 text-sm text-muted">Bu cildi satan mağaza kaydı henüz bulunamadı.</li>
              )}
            </ul>
            <p className="mt-3 text-xs text-muted">
              Fiyatlar mağazalardan otomatik kontrol edilir. Kargo ücreti ve kampanyalar sepet tutarına göre değişebilir.
            </p>
          </section>

          {/* Fiyat Geçmişi Grafiği */}
          <section className="glass p-5 sm:p-6">
            <h2 className="mb-3 font-display text-xl font-semibold">Fiyat geçmişi</h2>
            <PriceChart key={cur.v.id} points={cur.points} stores={cur.stores} now={cur.now} />
          </section>
        </div>
      </div>
    </div>
  );
}
