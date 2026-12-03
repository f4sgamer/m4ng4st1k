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
type Props = { volumes: CompleterVolume[]; offers: CompleteOffer[]; seriesId: number; slug: string; mine: Mine | null };
export function SeriesCompleter({ volumes, offers, seriesId, slug, mine: start }: Props) {
  const { mine, error, setOwned, setFavorite } = useMine(start);
  const [guest, setOff] = useState<Set<number>>(new Set());
  /** Girişliyse sahip olunan ciltler hesaba katılmaz. */
  const off = useMemo(() => (mine ? new Set(mine.owned) : guest), [mine, guest]);
  const ids = useMemo(() => volumes.filter((v) => !off.has(v.id)).map((v) => v.id), [volumes, off]);
  const { best, single } = useMemo(() => completeSeries(ids, offers), [ids, offers]);
  const cheapest = useMemo(() => completeSeries(volumes.map((v) => v.id), offers).best.picks, [volumes, offers]);
  const toggle = (id: number) => mine ? void setOwned(id, !off.has(id)) : setOff((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });

  return (
    <div className="flex flex-col lg:grid lg:grid-cols-[1fr_320px] lg:items-start lg:gap-8">
      <section aria-labelledby="tamamla" className="order-2 mt-8 border-t-2 border-ink bg-card p-5 lg:sticky lg:top-6 lg:mt-0">
        <h2 id="tamamla" className="font-display text-xl font-semibold">Tüm seriyi en ucuza tamamla</h2>
        <p className="mt-3 text-sm text-muted">{best.picks.size} cilt</p>
        <p className="font-display text-4xl font-bold text-price" aria-live="polite">{formatPrice(best.subtotal)}</p>
        <ul className="mt-4 space-y-2 text-sm">
          {best.baskets.map((b) => (
            <li key={b.storeId} className="flex justify-between gap-3">
              <span>{b.store}<span className="block text-muted">{b.count} cilt{b.shipping === 0 ? ", kargo bedava" : b.shipping ? `, + ${formatPrice(b.shipping)} kargo` : ""}</span></span>
              <span className="font-semibold">{formatPrice(b.subtotal)}</span>
            </li>
          ))}
        </ul>
        {best.baskets.length > 0 && (
          <p className="mt-4 border-t border-line pt-3 text-sm text-muted">{best.total !== null ? <>Kargo dahil <b className="text-ink">{formatPrice(best.total)}</b></> : "Kargo hariç. Kargo ücretini mağaza sepette hesaplar."}</p>
        )}
        {single && (
          <p className="mt-3 text-sm">Hepsini {single.baskets[0].store} mağazasından alırsan <b>{formatPrice(single.subtotal)}</b>{single.subtotal > best.subtotal ? ` (${formatPrice(single.subtotal - best.subtotal)} fark). ${single.baskets[0].shipping === 0 ? "Kargo bedava olur." : "Tek kargo ödersin."}` : "."}</p>
        )}
        {best.missing.length > 0 && <p className="mt-3 text-sm text-muted">{best.missing.length} cilt stokta olmadığı için toplama katılmadı.</p>}
        {!mine && <div className="mt-4 flex gap-4 text-sm">
          <button type="button" onClick={() => setOff(new Set())} className="cursor-pointer text-accent underline">Tümünü seç</button>
          <button type="button" onClick={() => setOff(new Set(volumes.map((v) => v.id)))} className="cursor-pointer text-accent underline">Seçimi kaldır</button>
        </div>}
      </section>
      <div className="lg:order-1">
        <div className="mb-4 flex flex-wrap gap-x-6 gap-y-2 text-muted">
          {mine ? <>
            <button type="button" aria-pressed={mine.favorite} onClick={() => setFavorite(seriesId, !mine.favorite)} className="cursor-pointer text-accent underline underline-offset-4">{mine.favorite ? "Favorilerimden çıkar" : "Favorilerime ekle"}</button>
            <span>{mine.owned.length} / {volumes.length} cilt sende. Hesap eksik ciltleri kapsar.</span>
          </> : <><span>Sende olan ciltlerin işaretini kaldır, toplam güncellensin.</span><Link href={`/giris?don=${encodeURIComponent(`/seri/${slug}`)}`} className="text-accent underline underline-offset-4">Kaydetmek için giriş yap</Link></>}
        </div>
        {error && <p role="alert" className="mb-4 text-sm">{error}</p>}
        <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 xl:grid-cols-4">
          {volumes.map((v, i) => {
            const o = cheapest.get(v.id);
            const on = !off.has(v.id);
            return (
              <li key={v.id} className={`flex flex-col overflow-hidden ${on ? "" : "opacity-50"}`}>
                <Link href={`/manga/${v.slug}`} prefetch={false} aria-label={v.name} tabIndex={-1}><Cover title={v.title} number={v.number} url={v.coverUrl} eager={i < 8} out={!o} borrowed={v.borrowed} /></Link>
                <div className="flex flex-1 flex-col pt-2.5">
                  <Link href={`/manga/${v.slug}`} prefetch={false} className="font-semibold hover:text-accent">{v.name}</Link>
                  {o ? <><p className="mt-1 font-display text-xl font-bold text-price">{formatPrice(o.price)}</p><p className="text-sm text-muted">{o.store}</p></> : <p className="mt-1 text-sm font-semibold text-muted">Stokta yok</p>}
                  <label className="mt-auto flex cursor-pointer items-center gap-2 pt-3 text-sm"><input type="checkbox" checked={mine ? !on : on} onChange={() => toggle(v.id)} aria-label={mine ? `${v.name} bende var` : `${v.name} hesaba katılsın`} className="size-4 accent-(--c-accent)" />{mine ? "Bende var" : "Hesaba kat"}</label>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
