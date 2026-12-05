"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { completeSeries, type CompleteOffer } from "@/lib/complete";
import type { Mine } from "@/lib/mine";
import { formatPrice } from "@/lib/text";
import { Cover } from "./Cover";
import { StoreLogo } from "./StoreLogo";
import { useMine } from "./useMine";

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
 * İşlevsel Seri Tamamlama Asistanı — Dergi stili & mobil kompakt akordeon:
 * - Eksik ciltleri veya aralıkları tek tıkla seçer, kargo dahil en ucuz mağaza kombinasyonunu hesaplar.
 * - Mobilde özet üstte kompakt durur, mağaza sepetleri isteğe bağlı açılır ki ciltlere hemen ulaşılabilsin.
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
  const [mobileBasketsOpen, setMobileBasketsOpen] = useState(false);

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
    listingIds.slice(0, 5).forEach((lid) => {
      window.open(`/git/${lid}`, "_blank", "noopener,noreferrer");
    });
  };

  const missingCount = activePlan.missing.length;

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_390px] lg:items-start lg:gap-7">
      {/* SAĞ / ÜST ÖZET PANEL */}
      <section aria-labelledby="tamamla" className="mag-panel-hard order-1 min-w-0 p-4 sm:p-5 lg:sticky lg:top-20 lg:z-10 lg:order-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 id="tamamla" className="font-display text-lg sm:text-xl">
              {fromVol || toVol
                ? `${fromVol ?? 1}–${toVol ?? volumes[volumes.length - 1]?.number ?? "son"}. cilt planı`
                : "Seriyi en ucuza tamamla"}
            </h2>
            <p className="mt-0.5 text-xs font-medium text-muted">
              {activePlan.picks.size} stoklu cilt seçili
              {missingCount > 0 ? ` · ${missingCount} stokta yok` : ""}
            </p>
          </div>
          {activePlan.baskets.length > 0 && (
            <span className="mag-badge mag-badge-ok shrink-0">{activePlan.baskets.length} mağaza</span>
          )}
        </div>

        {/* Plan Seçim Sekmeleri */}
        {(shippingSaving > 0 || single) && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setMode("optimal")}
              className={`tab min-h-9 px-3 text-xs ${mode === "optimal" ? "tab-on" : ""}`}
            >
              En ucuz karma
            </button>
            {single && (
              <button
                type="button"
                onClick={() => setMode("single")}
                className={`tab min-h-9 max-w-full px-3 text-xs whitespace-normal text-left leading-tight ${mode === "single" ? "tab-on" : ""}`}
              >
                Tek mağaza ({single.baskets[0].store})
              </button>
            )}
            {shippingSaving > 0 && (
              <button
                type="button"
                onClick={() => setMode("best")}
                className={`tab min-h-9 px-3 text-xs ${mode === "best" ? "tab-on" : ""}`}
              >
                Sadece ürün
              </button>
            )}
          </div>
        )}

        {/* Toplam Fiyat */}
        <div className="mt-3.5 border-2 border-[var(--mag-border)] bg-[var(--mag-yl-bg)] p-3.5 text-[var(--mag-yl-ink)]">
          <p className="mag-price text-3xl sm:text-[2.1rem]" aria-live="polite">
            {formatPrice(activePlan.total ?? activePlan.subtotal)}
          </p>
          <p className="mt-1 text-xs font-semibold opacity-90">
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
            <p className="mt-1.5 text-xs font-extrabold">
              ✓ Mağaza birleştirme ile {formatPrice(shippingSaving)} kargo tasarrufu!
            </p>
          )}
        </div>

        {/* Mobilde mağaza sepetlerini aç/kapat düğmesi */}
        {activePlan.baskets.length > 0 && (
          <button
            type="button"
            onClick={() => setMobileBasketsOpen((v) => !v)}
            aria-expanded={mobileBasketsOpen}
            className="glass-btn mt-3 w-full justify-between text-xs lg:hidden"
          >
            <span>
              {mobileBasketsOpen
                ? "Mağaza sepetlerini gizle"
                : `Mağaza sepetlerini gör (${activePlan.baskets.length} mağaza)`}
            </span>
            <span aria-hidden>{mobileBasketsOpen ? "▴" : "▾"}</span>
          </button>
        )}

        {/* Mağaza Sepetleri */}
        <div className={`${mobileBasketsOpen ? "block" : "hidden"} lg:block`}>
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
                  <li key={b.storeId} className="border-2 border-[var(--mag-border)] bg-bg p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <StoreLogo slug={b.storeSlug} name={b.store} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-extrabold">{b.store}</p>
                          <p className="text-[11px] font-medium text-muted">
                            {b.count} cilt ·{" "}
                            {b.shipping === 0
                              ? "Ücretsiz kargo"
                              : b.shipping
                                ? `+${formatPrice(b.shipping)} kargo`
                                : "Kargo hariç"}
                          </p>
                        </div>
                      </div>
                      <span className="mag-price shrink-0 text-base text-ink">{formatPrice(b.subtotal)}</span>
                    </div>

                    {/* Ücretsiz kargo eşiği ilerleme çubuğu */}
                    {b.freeThreshold !== null && (
                      <div className="mt-2.5">
                        <div className="h-2.5 w-full overflow-hidden border border-[var(--mag-border)] bg-card">
                          <div
                            className={`h-full transition-all ${remainingFree === 0 ? "bg-[var(--c-drop)]" : "bg-[var(--mag-yellow)]"}`}
                            style={{ width: `${pctFree}%` }}
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-muted">
                          {remainingFree === 0 ? (
                            <span className="font-extrabold text-drop">✓ Ücretsiz kargo limitine ulaştın!</span>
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
                            className="glass-btn min-h-9 px-2.5 py-1 text-xs"
                          >
                            <span>{vol?.name ?? "Cilt"}</span>
                            <span className="mag-price text-xs text-price">{formatPrice(it.price)}</span>
                            <span aria-hidden>↗</span>
                          </a>
                        );
                      })}
                      {!isOpen && sortedItems.length > 4 && (
                        <button
                          type="button"
                          onClick={() => setExpandedStore(b.storeId)}
                          className="glass-btn min-h-9 px-2.5 py-1 text-xs text-accent2"
                        >
                          +{sortedItems.length - 4} cilt daha
                        </button>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2 border-t-2 border-line pt-2.5">
                      <a
                        href={`/git/${sortedItems[0].listingId}`}
                        target="_blank"
                        rel="sponsored nofollow noopener"
                        className="btn-primary flex-1 text-center text-xs"
                      >
                        {b.store} sayfasına git ↗
                      </a>
                      {sortedItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => openBasketLinks(sortedItems.map((x) => x.listingId))}
                          className="glass-btn hidden text-xs md:inline-flex"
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
        </div>

        {/* Hızlı Seçim Sıfırlama */}
        <div className="mt-4 flex flex-wrap gap-2 border-t-2 border-line pt-3 text-xs">
          {(fromVol !== null || toVol !== null) && (
            <button type="button" onClick={() => applyRange(null, null)} className="glass-btn min-h-9 px-3 text-xs">
              Tüm ciltleri dahil et
            </button>
          )}
          {!mine && (
            <>
              <button type="button" onClick={() => applyRange(null, null)} className="glass-btn min-h-9 px-3 text-xs">
                Tümünü seç
              </button>
              <button type="button" onClick={() => setGuestExcluded(new Set(volumes.map((v) => v.id)))} className="glass-btn min-h-9 px-3 text-xs">
                Temizle
              </button>
            </>
          )}
        </div>
      </section>

      {/* SOL ALAN: Hızlı Aralık Seçiciler + Cilt Kartları */}
      <div className="order-2 lg:order-1">
        {(animeNote || animeResumeVolume) && (() => {
          const maxTrVol = volumes.reduce((m, v) => Math.max(m, v.number), 0);
          const noAnime = !animeResumeVolume && Boolean(animeNote && /animesi bulunamadı|anime uyarlaması bulun/i.test(animeNote));
          const hasResumeInTr = Boolean(animeResumeVolume && animeResumeVolume <= maxTrVol);
          if (noAnime) {
            return (
              <div className="mag-panel mb-4 flex flex-wrap items-start justify-between gap-3 px-4 py-3.5 text-sm">
                <div>
                  <p className="font-extrabold text-ink">Anime uyarlaması</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted sm:text-sm">{animeNote}</p>
                </div>
              </div>
            );
          }
          return (
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-[2.5px] border-[var(--mag-yl-ink)] bg-[var(--mag-yl-bg)] px-4 py-3.5 text-sm text-[var(--mag-yl-ink)]">
              <div className="min-w-0 flex-1">
                <p className="font-extrabold">Anime sonrası devam rehberi</p>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed opacity-95 sm:text-sm">
                  {animeNote ?? `Anime sonrası ${animeResumeVolume}. ciltten devam edebilirsin.`}
                </p>
                {animeResumeVolume && !hasResumeInTr && maxTrVol > 0 && (
                  <p className="mt-1.5 text-xs font-bold opacity-85">
                    Devam noktası: {animeResumeVolume}. cilt (Türkiye baskısı şu an {maxTrVol}. cilde kadar yayımlandı).
                  </p>
                )}
              </div>
              {hasResumeInTr && animeResumeVolume && (
                <button
                  type="button"
                  onClick={() => applyRange(fromVol === animeResumeVolume ? null : animeResumeVolume, null)}
                  className="btn-primary shrink-0 text-xs"
                >
                  {fromVol === animeResumeVolume ? "Tüm ciltleri dahil et" : `${animeResumeVolume}. ciltten sona hesapla`}
                </button>
              )}
            </div>
          );
        })()}

        {/* Hızlı Seri Tamamlama Kontrolleri */}
        <div className="mag-panel mb-5 flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {mine ? (
              <>
                <button
                  type="button"
                  aria-pressed={mine.favorite}
                  onClick={() => void setFavorite(seriesId, !mine.favorite)}
                  className={`glass-btn text-xs ${mine.favorite ? "glass-btn-active" : ""}`}
                >
                  {mine.favorite ? "★ Takip ediliyor" : "+ Seriyi takip et"}
                </button>
                <span className="px-1 font-medium text-muted">
                  <b className="text-ink">{mine.owned.length} / {volumes.length}</b> cilt kitaplığında · hesap eksikleri kapsar
                </span>
              </>
            ) : (
              <Link href={`/giris?don=${encodeURIComponent(`/seri/${slug}`)}`} className="glass-btn text-xs">
                Kitaplığını kaydetmek için giriş yap →
              </Link>
            )}
          </div>

          {volumes.length >= 6 && (
            <div className="mag-tabs md:flex-wrap">
              <button
                type="button"
                onClick={() => applyRange(null, null)}
                className={`tab min-h-9 px-3 text-xs ${fromVol === null && toVol === null ? "tab-on" : ""}`}
              >
                Tümü
              </button>
              <button
                type="button"
                onClick={() => applyRange(1, Math.min(5, volumes.length))}
                className={`tab min-h-9 px-3 text-xs ${fromVol === 1 && toVol === Math.min(5, volumes.length) ? "tab-on" : ""}`}
              >
                İlk 5 cilt
              </button>
              {volumes.length >= 10 && (
                <button
                  type="button"
                  onClick={() => applyRange(1, 10)}
                  className={`tab min-h-9 px-3 text-xs ${fromVol === 1 && toVol === 10 ? "tab-on" : ""}`}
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
                className="tab min-h-9 px-3 text-xs"
              >
                Son 5 cilt
              </button>
            </div>
          )}
        </div>

        {error && <p role="alert" className="mb-4 text-sm font-bold text-price">{error}</p>}

        {/* Cilt Kartları Izgarası */}
        <ul className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-4">
          {volumes.map((v, i) => {
            const o = activePlan.picks.get(v.id) ?? cheapest.get(v.id);
            const inRange = (fromVol === null || v.number >= fromVol) && (toVol === null || v.number <= toVol);
            const isOwned = ownedSet.has(v.id);
            const included = !isOwned && inRange;
            const stockAlert = mine?.alerts[v.id]?.kind === "stock";

            return (
              <li
                key={v.id}
                className={`mag-panel flex flex-col p-2.5 transition-opacity ${included ? "" : "opacity-60"}`}
              >
                <Link href={`/manga/${v.slug}`} prefetch={false} aria-label={v.name} className="mag-cv block">
                  <Cover title={v.title} number={v.number} url={v.coverUrl} fillContainer eager={i < 8} out={!o} borrowed={v.borrowed} />
                </Link>
                <div className="flex flex-1 flex-col pt-2.5">
                  <Link href={`/manga/${v.slug}`} prefetch={false} className="text-sm font-extrabold hover:underline">
                    {v.name}
                  </Link>
                  {o ? (
                    <div className="mt-1">
                      <p className="mag-price text-xl text-price">{formatPrice(o.price)}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                        <StoreLogo slug={o.storeSlug} name={o.store} size="sm" />
                        <span className="truncate font-medium">{o.store}</span>
                      </p>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs font-bold text-muted">Stokta yok</p>
                  )}

                  <div className="mt-auto flex flex-col gap-1.5 pt-3">
                    {o ? (
                      <a
                        href={`/git/${o.listingId}`}
                        target="_blank"
                        rel="sponsored nofollow noopener"
                        className="glass-btn w-full justify-center text-xs text-accent2"
                      >
                        Mağazaya git ↗
                      </a>
                    ) : mine ? (
                      <button
                        type="button"
                        onClick={() => void setAlert(v.id, stockAlert ? null : 0, stockAlert ? "price" : "stock")}
                        className={`glass-btn w-full justify-center text-xs ${stockAlert ? "glass-btn-active" : ""}`}
                      >
                        {stockAlert ? "✓ Stok alarmı açık" : "Stok alarmı kur"}
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => toggleVolume(v.id)}
                      className={`glass-btn w-full justify-center text-xs ${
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
