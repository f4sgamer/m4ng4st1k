"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { completeSeries, type CompleteOffer } from "@/lib/complete";
import { formatPrice } from "@/lib/text";
import type { Mine } from "@/lib/mine";
import { useMine } from "./useMine";
import { Cover } from "./Cover";

export type CompleterVolume = { id: number; slug: string; name: string; title: string; number: number; coverUrl: string | null; borrowed?: boolean };

/** İşaretli ciltler hesaba katılır; kullanıcı sahip olduklarının işaretini kaldırır. */
type Props = {
  volumes: CompleterVolume[]; offers: CompleteOffer[]; seriesId: number; slug: string; mine: Mine | null;
  animeNote?: string | null; animeResumeVolume?: number | null; initialFrom?: number | null;
};
export function SeriesCompleter({ volumes, offers, seriesId, slug, mine: start, animeNote, animeResumeVolume, initialFrom }: Props) {
  const { mine, error, setOwned, setRead, setFavorite } = useMine(start);
  const [fromVol, setFromVol] = useState<number | null>(initialFrom ?? null);
  const [guest, setOff] = useState<Set<number>>(() => new Set());
  const [mode, setMode] = useState<"optimal" | "best">("optimal");
  /** Girişliyse sahip olunan ciltler hesaba katılmaz; anime devam filtresi varsa önceki ciltler de hariç tutulur. */
  const off = useMemo(() => (mine ? new Set(mine.owned) : guest), [mine, guest]);
  const ids = useMemo(
    () => volumes.filter((v) => !off.has(v.id) && (fromVol === null || v.number >= fromVol)).map((v) => v.id),
    [volumes, off, fromVol],
  );
  const { best, optimal, shippingSaving, single } = useMemo(() => completeSeries(ids, offers), [ids, offers]);
  const activePlan = mode === "optimal" && optimal.total !== null ? optimal : best;
  const cheapest = useMemo(() => completeSeries(volumes.map((v) => v.id), offers).best.picks, [volumes, offers]);
  const toggle = (id: number) => mine ? void setOwned(id, !off.has(id)) : setOff((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });

  return (
    <div className="flex flex-col lg:grid lg:grid-cols-[1fr_340px] lg:items-start lg:gap-8">
      <section aria-labelledby="tamamla" className="order-2 mt-8 border-t-2 border-ink bg-card p-5 lg:sticky lg:top-6 lg:mt-0">
        <h2 id="tamamla" className="font-display text-xl font-semibold">
          {fromVol ? `${fromVol}. ciltten sona tamamla` : "Tüm seriyi en ucuza tamamla"}
        </h2>
        {shippingSaving > 0 && (
          <div className="mt-3 flex gap-2 text-xs">
            <button type="button" onClick={() => setMode("optimal")}
              className={`cursor-pointer border px-2.5 py-1 ${mode === "optimal" ? "border-accent bg-accent font-semibold text-on-accent" : "border-line hover:border-accent"}`}>
              Kargo dahil en ucuz
            </button>
            <button type="button" onClick={() => setMode("best")}
              className={`cursor-pointer border px-2.5 py-1 ${mode === "best" ? "border-accent bg-accent font-semibold text-on-accent" : "border-line hover:border-accent"}`}>
              Ürün en ucuz
            </button>
          </div>
        )}
        <p className="mt-3 text-sm text-muted">{activePlan.picks.size} cilt{fromVol ? ` (${fromVol}. ciltten itibaren)` : ""}</p>
        <p className="font-display text-4xl font-bold text-price" aria-live="polite">
          {formatPrice(activePlan.total ?? activePlan.subtotal)}
        </p>
        {activePlan.total !== null && (
          <p className="text-xs text-muted">
            Ürün toplamı {formatPrice(activePlan.subtotal)}
            {activePlan.total === activePlan.subtotal ? " · Kargo bedava" : ` + ${formatPrice(activePlan.total - activePlan.subtotal)} kargo`}
          </p>
        )}
        {shippingSaving > 0 && mode === "optimal" && (
          <p className="mt-2 border-l-2 border-drop pl-2 text-xs font-semibold text-drop">
            Kargo eşiklerini birleştirerek {formatPrice(shippingSaving)} tasarruf sağlıyor.
          </p>
        )}
        <ul className="mt-4 space-y-2 text-sm">
          {activePlan.baskets.map((b) => (
            <li key={b.storeId} className="flex justify-between gap-3">
              <span>{b.store}<span className="block text-muted">{b.count} cilt{b.shipping === 0 ? ", kargo bedava" : b.shipping ? `, + ${formatPrice(b.shipping)} kargo` : ""}</span></span>
              <span className="font-semibold">{formatPrice(b.subtotal)}</span>
            </li>
          ))}
        </ul>
        {activePlan.baskets.length > 0 && activePlan.total === null && (
          <p className="mt-4 border-t border-line pt-3 text-sm text-muted">Kargo hariç. Kargo ücretini mağaza sepette hesaplar.</p>
        )}
        {single && (
          <p className="mt-3 border-t border-line pt-3 text-sm">
            Hepsini <b>{single.baskets[0].store}</b> mağazasından alırsan <b>{formatPrice(single.total ?? single.subtotal)}</b>
            {single.baskets[0].shipping === 0 ? " (kargo bedava)." : " (tek kargo)."}
          </p>
        )}
        {activePlan.missing.length > 0 && <p className="mt-3 text-sm text-muted">{activePlan.missing.length} cilt stokta olmadığı için toplama katılmadı.</p>}
        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          {fromVol !== null && <button type="button" onClick={() => setFromVol(null)} className="cursor-pointer text-accent underline">1. ciltten itibaren göster</button>}
          {!mine && <>
            <button type="button" onClick={() => { setFromVol(null); setOff(new Set()); }} className="cursor-pointer text-accent underline">Tümünü seç</button>
            <button type="button" onClick={() => setOff(new Set(volumes.map((v) => v.id)))} className="cursor-pointer text-accent underline">Seçimi kaldır</button>
          </>}
        </div>
      </section>
      <div className="lg:order-1">
        {(animeNote || animeResumeVolume) && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-l-4 border-accent bg-card px-4 py-3 text-sm">
            <div>
              <p className="font-semibold">Anime sonrası devam rehberi</p>
              <p className="text-muted">{animeNote ?? `Anime sonrası ${animeResumeVolume}. ciltten devam edebilirsin.`}</p>
            </div>
            {animeResumeVolume && (
              <button type="button" onClick={() => setFromVol(fromVol === animeResumeVolume ? null : animeResumeVolume)}
                className="cursor-pointer bg-accent px-3.5 py-2 text-xs font-semibold text-on-accent hover:opacity-85">
                {fromVol === animeResumeVolume ? "Tüm ciltleri dahil et" : `${animeResumeVolume}. ciltten sona hesapla`}
              </button>
            )}
          </div>
        )}
        <div className="mb-4 flex flex-wrap gap-x-6 gap-y-2 text-muted">
          {mine ? <>
            <button type="button" aria-pressed={mine.favorite} onClick={() => setFavorite(seriesId, !mine.favorite)} className="cursor-pointer text-accent underline underline-offset-4">{mine.favorite ? "Favorilerimden çıkar" : "Favorilerime ekle"}</button>
            <span>{mine.owned.length} / {volumes.length} cilt sende · {mine.read.length} okundu. Hesap eksik ciltleri kapsar.</span>
          </> : <><span>Sende olan ciltlerin işaretini kaldır, toplam güncellensin.</span><Link href={`/giris?don=${encodeURIComponent(`/seri/${slug}`)}`} className="text-accent underline underline-offset-4">Kaydetmek için giriş yap</Link></>}
        </div>
        {error && <p role="alert" className="mb-4 text-sm">{error}</p>}
        <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 xl:grid-cols-4">
          {volumes.map((v, i) => {
            const o = activePlan.picks.get(v.id) ?? cheapest.get(v.id);
            const inRange = fromVol === null || v.number >= fromVol;
            const on = !off.has(v.id) && inRange;
            const isRead = mine?.read.includes(v.id) ?? false;
            return (
              <li key={v.id} className={`flex flex-col overflow-hidden ${on ? "" : "opacity-50"}`}>
                <Link href={`/manga/${v.slug}`} prefetch={false} aria-label={v.name} tabIndex={-1}><Cover title={v.title} number={v.number} url={v.coverUrl} eager={i < 8} out={!o} borrowed={v.borrowed} /></Link>
                <div className="flex flex-1 flex-col pt-2.5">
                  <Link href={`/manga/${v.slug}`} prefetch={false} className="font-semibold hover:text-accent">{v.name}</Link>
                  {o ? <><p className="mt-1 font-display text-xl font-bold text-price">{formatPrice(o.price)}</p><p className="text-sm text-muted">{o.store}</p></> : <p className="mt-1 text-sm font-semibold text-muted">Stokta yok</p>}
                  <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-sm">
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input type="checkbox" checked={mine ? off.has(v.id) : on} onChange={() => toggle(v.id)} aria-label={mine ? `${v.name} bende var` : `${v.name} hesaba katılsın`} className="size-4 accent-(--c-accent)" />
                      {mine ? "Bende var" : "Hesaba kat"}
                    </label>
                    {mine && (
                      <label className="flex cursor-pointer items-center gap-1.5 text-muted">
                        <input type="checkbox" checked={isRead} onChange={(e) => setRead(v.id, e.target.checked)} aria-label={`${v.name} okundu`} className="size-4 accent-(--c-accent)" />
                        Okudum
                      </label>
                    )}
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
