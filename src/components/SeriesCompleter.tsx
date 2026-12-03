"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { completeSeries, type CompleteOffer } from "@/lib/complete";
import { formatPrice } from "@/lib/text";
import type { Mine } from "@/lib/mine";
import { useMine } from "./useMine";
import { Cover } from "./Cover";
import { StoreLogo } from "./StoreLogo";

export type CompleterVolume = {
  id: number;
  slug: string;
  name: string;
  title: string;
  number: number;
  coverUrl: string | null;
  borrowed?: boolean;
};

type Props = {
  volumes: CompleterVolume[];
  offers: CompleteOffer[];
  seriesId: number;
  slug: string;
  mine: Mine | null;
  animeNote?: string | null;
  animeResumeVolume?: number | null;
  initialFrom?: number | null;
};

/**
 * İşlevsel Seri Tamamlama Asistanı:
 * - Eksik ciltleri veya aralıkları tek tıkla seçer, kargo dahil en ucuz mağaza kombinasyonunu hesaplar.
 * - Her mağaza sepeti için doğrudan cilt linkleri (/git/[id]), toplu açma ve ücretsiz kargo ilerleme çubuğu sunar.
 */
export function SeriesCompleter({
  volumes,
  offers,
  seriesId,
  slug,
  mine: start,
  animeNote,
  animeResumeVolume,
  initialFrom,
}: Props) {
  const { mine, error, setOwned, setFavorite, setAlert } = useMine(start);
  const [fromVol, setFromVol] = useState<number | null>(initialFrom ?? null);
  const [toVol, setToVol] = useState<number | null>(null);
  const [guestExcluded, setGuestExcluded] = useState<Set<number>>(() => new Set());
  const [mode, setMode] = useState<"optimal" | "single" | "best">("optimal");
  const [expandedStore, setExpandedStore] = useState<number | null>(null);

  const ownedSet = useMemo(() => (mine ? new Set(mine.owned) : guestExcluded), [mine, guestExcluded]);
  const volById = useMemo(() => new Map(volumes.map((v) => [v.id, v])), [volumes]);

  const ids = useMemo(
    () =>
      volumes
        .filter((v) => !ownedSet.has(v.id) && (fromVol === null || v.number >= fromVol) && (toVol === null || v.number <= toVol))
        .map((v) => v.id),
    [volumes, ownedSet, fromVol, toVol],
  );

  const { best, optimal, shippingSaving, single } = useMemo(() => completeSeries(ids, offers), [ids, offers]);
  const activePlan =
    mode === "single" && single
      ? single
      : mode === "optimal" && optimal.total !== null
        ? optimal
        : best;

  const cheapest = useMemo(() => completeSeries(volumes.map((v) => v.id), offers).best.picks, [volumes, offers]);

  const toggleVolume = (id: number) => {
    if (mine) {
      void setOwned(id, !ownedSet.has(id));
    } else {
      setGuestExcluded((s) => {
        const n = new Set(s);
        if (!n.delete(id)) n.add(id);
        return n;
      });
    }
  };

  const applyRange = (from: number | null, to: number | null) => {
    setFromVol(from);
    setToVol(to);
    if (!mine) setGuestExcluded(new Set());
  };

  const openBasketLinks = (listingIds: number[]) => {
    // Tarayıcı açılır pencere kısıtlamasına takılmamak için kontrollü biçimde en fazla 5 sekmeyi açar.
    listingIds.slice(0, 5).forEach((lid) => {
      window.open(`/git/${lid}`, "_blank", "noopener,noreferrer");
    });
  };

  const missingCount = activePlan.missing.length;

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_375px] lg:items-start lg:gap-7">
      {/* SAĞ / ÜST ÖZET PANEL: Akıllı Mağaza Sepetleri ve Doğrudan Satın Alma Linkleri */}
      <section aria-labelledby="tamamla" className="glass-strong order-1 p-4 sm:p-5 lg:sticky lg:top-20 lg:order-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 id="tamamla" className="font-display text-lg font-bold sm:text-xl">
              {fromVol || toVol
                ? `${fromVol ?? 1}–${toVol ?? volumes[volumes.length - 1]?.number ?? "son"}. cilt planı`
                : "Seriyi en ucuza tamamla"}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              {activePlan.picks.size} stoklu cilt seçili
              {missingCount > 0 ? ` · ${missingCount} stokta yok` : ""}
            </p>
          </div>
          {activePlan.baskets.length > 0 && (
            <span className="rounded-full bg-emerald-600/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
              {activePlan.baskets.length} mağaza
            </span>
          )}
        </div>

        {/* Plan Seçim Sekmeleri */}
        {(shippingSaving > 0 || single) && (
          <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setMode("optimal")}
              className={`glass-btn rounded-full px-3 py-1 text-xs ${mode === "optimal" ? "glass-btn-active" : ""}`}
            >
              En ucuz karma
            </button>
            {single && (
              <button
                type="button"
                onClick={() => setMode("single")}
                className={`glass-btn rounded-full px-3 py-1 text-xs ${mode === "single" ? "glass-btn-active" : ""}`}
              >
                Tek mağaza ({single.baskets[0].store})
              </button>
            )}
            {shippingSaving > 0 && (
              <button
                type="button"
                onClick={() => setMode("best")}
                className={`glass-btn rounded-full px-3 py-1 text-xs ${mode === "best" ? "glass-btn-active" : ""}`}
              >
                Sadece ürün fiyatı
              </button>
            )}
          </div>
        )}

        {/* Toplam Fiyat */}
        <div className="mt-3.5 rounded-2xl border border-line bg-bg/55 p-3.5">
          <p className="font-mono text-3xl font-bold tracking-tight text-price" aria-live="polite">
            {formatPrice(activePlan.total ?? activePlan.subtotal)}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {activePlan.total !== null ? (
              <>
                Ürünler {formatPrice(activePlan.subtotal)}
                {activePlan.total === activePlan.subtotal
                  ? " · Kargo dahil (Ücretsiz)"
                  : ` · Kargo hariç (+${formatPrice(activePlan.total - activePlan.subtotal)})`}
              </>
            ) : (
              "Kargo hariç toplam (kargo mağaza sepetinde hesaplanır)"
            )}
          </p>
          {shippingSaving > 0 && mode === "optimal" && (
            <p className="mt-1.5 text-xs font-semibold text-drop">
              ✓ Mağaza birleştirme ile {formatPrice(shippingSaving)} kargo tasarrufu!
            </p>
          )}
        </div>

        {/* Mağaza Sepetleri + Ücretsiz Kargo Çubuğu + Doğrudan Cilt Linkleri */}
        {activePlan.baskets.length > 0 ? (
          <ul className="mt-4 space-y-3">
            {activePlan.baskets.map((b) => {
              const sortedItems = [...b.items].sort(
                (a, c) => (volById.get(a.volumeId)?.number ?? 0) - (volById.get(c.volumeId)?.number ?? 0),
              );
              const isOpen = expandedStore === b.storeId || activePlan.baskets.length === 1;
              const remainingFree =
                b.freeThreshold && b.subtotal < b.freeThreshold ? b.freeThreshold - b.subtotal : 0;
              const pctFree = b.freeThreshold ? Math.min(100, Math.round((b.subtotal / b.freeThreshold) * 100)) : 0;

              return (
                <li key={b.storeId} className="rounded-2xl border border-line bg-bg/45 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <StoreLogo slug={b.storeSlug} name={b.store} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">{b.store}</p>
                        <p className="text-[11px] text-muted">
                          {b.count} cilt ·{" "}
                          {b.shipping === 0
                            ? "Kargo dahil (Ücretsiz)"
                            : b.shipping
                              ? `Kargo hariç (+${formatPrice(b.shipping)})`
                              : "Kargo hariç"}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-sm font-bold text-ink">{formatPrice(b.subtotal)}</span>
                  </div>

                  {/* Ücretsiz kargo eşiği ilerleme çubuğu */}
                  {b.freeThreshold !== null && (
                    <div className="mt-2">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
                        <div
                          className={`h-full rounded-full transition-all ${remainingFree === 0 ? "bg-emerald-600" : "bg-amber-600"}`}
                          style={{ width: `${pctFree}%` }}
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-muted">
                        {remainingFree === 0 ? (
                          <span className="font-semibold text-drop">✓ Ücretsiz kargo limitine ulaştın!</span>
                        ) : (
                          <>Ücretsiz kargo için <b>{formatPrice(remainingFree)}</b> kaldı</>
                        )}
                      </p>
                    </div>
                  )}

                  {/* Doğrudan mağaza cilt linkleri */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {(isOpen ? sortedItems : sortedItems.slice(0, 4)).map((it) => {
                      const vol = volById.get(it.volumeId);
                      return (
                        <a
                          key={it.listingId}
                          href={`/git/${it.listingId}`}
                          target="_blank"
                          rel="sponsored nofollow noopener"
                          className="glass-btn rounded-full px-2.5 py-1 text-[11px]"
                        >
                          <span>{vol?.name ?? "Cilt"}</span>
                          <span className="font-mono text-price">{formatPrice(it.price)}</span>
                          <span aria-hidden>↗</span>
                        </a>
                      );
                    })}
                    {!isOpen && sortedItems.length > 4 && (
                      <button
                        type="button"
                        onClick={() => setExpandedStore(b.storeId)}
                        className="glass-btn rounded-full px-2.5 py-1 text-[11px] text-accent2"
                      >
                        +{sortedItems.length - 4} cilt daha
                      </button>
                    )}
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-line pt-2">
                    <a
                      href={`/git/${sortedItems[0].listingId}`}
                      target="_blank"
                      rel="sponsored nofollow noopener"
                      className="btn-primary flex-1 py-1.5 text-center text-xs"
                    >
                      {b.store} sayfasına git ↗
                    </a>
                    {sortedItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => openBasketLinks(sortedItems.map((x) => x.listingId))}
                        className="glass-btn rounded-full px-3 py-1.5 text-[11px]"
                        title="Bu mağazadaki ilk 5 cildi yeni sekmelerde açar"
                      >
                        {sortedItems.length <= 5 ? `${sortedItems.length} cildi aç ↗` : "İlk 5 cildi aç ↗"}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-4 text-xs text-muted">
            Hesaplamak için soldan eksik ciltlerini seç.
          </p>
        )}

        {/* Hızlı Seçim Sıfırlama */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3 text-xs">
          {(fromVol !== null || toVol !== null) && (
            <button type="button" onClick={() => applyRange(null, null)} className="glass-btn rounded-full px-3 py-1 text-xs">
              Tüm ciltleri dahil et
            </button>
          )}
          {!mine && (
            <>
              <button type="button" onClick={() => applyRange(null, null)} className="glass-btn rounded-full px-3 py-1 text-xs">
                Tümünü seç
              </button>
              <button type="button" onClick={() => setGuestExcluded(new Set(volumes.map((v) => v.id)))} className="glass-btn rounded-full px-3 py-1 text-xs">
                Temizle
              </button>
            </>
          )}
        </div>
      </section>

      {/* SOL ALAN: Hızlı Aralık Seçiciler + Cilt Kartları */}
      <div className="order-2 lg:order-1">
        {(animeNote || animeResumeVolume) && (
          <div className="glass mb-4 flex flex-wrap items-center justify-between gap-3 border-l-4 border-accent2 px-4 py-3 text-sm">
            <div>
              <p className="font-semibold">Anime sonrası devam rehberi</p>
              <p className="text-xs text-muted sm:text-sm">
                {animeNote ?? `Anime sonrası ${animeResumeVolume}. ciltten devam edebilirsin.`}
              </p>
            </div>
            {animeResumeVolume && (
              <button
                type="button"
                onClick={() => applyRange(fromVol === animeResumeVolume ? null : animeResumeVolume, null)}
                className="btn-primary px-4 py-1.5 text-xs"
              >
                {fromVol === animeResumeVolume ? "Tüm ciltleri dahil et" : `${animeResumeVolume}. ciltten sona hesapla`}
              </button>
            )}
          </div>
        )}

        {/* Hızlı Seri Tamamlama Kontrolleri */}
        <div className="glass mb-4 flex flex-wrap items-center justify-between gap-2.5 p-3.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {mine ? (
              <>
                <button
                  type="button"
                  aria-pressed={mine.favorite}
                  onClick={() => void setFavorite(seriesId, !mine.favorite)}
                  className={`glass-btn rounded-full px-3.5 py-1.5 text-xs ${mine.favorite ? "glass-btn-active" : ""}`}
                >
                  {mine.favorite ? "★ Takip ediliyor" : "+ Seriyi takip et"}
                </button>
                <span className="px-1 text-muted">
                  <b>{mine.owned.length} / {volumes.length}</b> cilt kitaplığında · hesap eksikleri kapsar
                </span>
              </>
            ) : (
              <Link href={`/giris?don=${encodeURIComponent(`/seri/${slug}`)}`} className="glass-btn rounded-full px-3.5 py-1.5 text-xs">
                Kitaplığını kaydetmek için giriş yap →
              </Link>
            )}
          </div>

          {volumes.length >= 6 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyRange(null, null)}
                className={`glass-btn rounded-full px-2.5 py-1 text-[11px] ${fromVol === null && toVol === null ? "glass-btn-active" : ""}`}
              >
                Tümü
              </button>
              <button
                type="button"
                onClick={() => applyRange(1, Math.min(5, volumes.length))}
                className={`glass-btn rounded-full px-2.5 py-1 text-[11px] ${fromVol === 1 && toVol === Math.min(5, volumes.length) ? "glass-btn-active" : ""}`}
              >
                İlk 5 cilt
              </button>
              {volumes.length >= 10 && (
                <button
                  type="button"
                  onClick={() => applyRange(1, 10)}
                  className={`glass-btn rounded-full px-2.5 py-1 text-[11px] ${fromVol === 1 && toVol === 10 ? "glass-btn-active" : ""}`}
                >
                  1–10. cilt
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const lastNums = volumes.slice(-5);
                  applyRange(lastNums[0]?.number ?? 1, null);
                }}
                className="glass-btn rounded-full px-2.5 py-1 text-[11px]"
              >
                Son 5 cilt
              </button>
            </div>
          )}
        </div>

        {error && <p role="alert" className="mb-4 text-sm text-price">{error}</p>}

        {/* Cilt Kartları Izgarası */}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {volumes.map((v, i) => {
            const o = activePlan.picks.get(v.id) ?? cheapest.get(v.id);
            const inRange = (fromVol === null || v.number >= fromVol) && (toVol === null || v.number <= toVol);
            const isOwned = ownedSet.has(v.id);
            const included = !isOwned && inRange;
            const stockAlert = mine?.alerts[v.id]?.kind === "stock";

            return (
              <li
                key={v.id}
                className={`glass-card flex flex-col overflow-hidden p-2.5 transition-opacity ${included ? "" : "opacity-60"}`}
              >
                <Link href={`/manga/${v.slug}`} prefetch={false} aria-label={v.name} className="overflow-hidden rounded-xl">
                  <Cover title={v.title} number={v.number} url={v.coverUrl} eager={i < 8} out={!o} borrowed={v.borrowed} />
                </Link>
                <div className="flex flex-1 flex-col pt-2">
                  <Link href={`/manga/${v.slug}`} prefetch={false} className="text-sm font-semibold hover:text-accent2">
                    {v.name}
                  </Link>
                  {o ? (
                    <div className="mt-1">
                      <p className="font-mono text-lg font-bold text-price">{formatPrice(o.price)}</p>
                      <p className="flex items-center gap-1.5 text-xs text-muted">
                        <StoreLogo slug={o.storeSlug} name={o.store} size="sm" />
                        <span className="truncate">{o.store}</span>
                      </p>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs font-semibold text-muted">Stokta yok</p>
                  )}

                  <div className="mt-auto flex flex-col gap-1.5 pt-2.5">
                    {o ? (
                      <a
                        href={`/git/${o.listingId}`}
                        target="_blank"
                        rel="sponsored nofollow noopener"
                        className="glass-btn w-full justify-center py-1.5 text-xs text-accent2"
                      >
                        Mağazaya git ↗
                      </a>
                    ) : mine ? (
                      <button
                        type="button"
                        onClick={() => void setAlert(v.id, stockAlert ? null : 0, stockAlert ? "price" : "stock")}
                        className={`glass-btn w-full justify-center py-1.5 text-xs ${stockAlert ? "glass-btn-active" : ""}`}
                      >
                        {stockAlert ? "✓ Stok alarmı açık" : "🔔 Stok alarmı kur"}
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => toggleVolume(v.id)}
                      className={`glass-btn w-full justify-center py-1.5 text-xs ${
                        mine
                          ? isOwned
                            ? "glass-btn-danger"
                            : ""
                          : included
                            ? "glass-btn-active"
                            : ""
                      }`}
                    >
                      {mine
                        ? isOwned
                          ? "Kitaplığımdan çıkar"
                          : "+ Kitaplığıma ekle"
                        : included
                          ? "✓ Hesapta"
                          : "+ Hesaba kat"}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
