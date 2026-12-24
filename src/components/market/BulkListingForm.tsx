"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { bulkCreateAction } from "@/app/ikinci-el/actions";
import { CONDITIONS, DELIVERY_MODES, TURKEY_CITIES, suggestFairUsedPrice, type DeliveryMode, type MarketCondition } from "@/lib/market-shared";
import { formatPrice } from "@/lib/text";
import { Flash, useMarketAction } from "./useMarketAction";

type Vol = { volumeId: number; seriesTitle: string; number: number; label: string | null; retailPrice: number | null; paidPrice: number | null };

/** Kitaplıktan toplu ilan: ciltleri seç, kondisyon ve fiyatı öneriden al, tek tıkla yayınla. */
export function BulkListingForm({ volumes, max, isPro }: { volumes: Vol[]; max: number; isPro: boolean }) {
  const { pending, msg, run } = useMarketAction();
  const [picked, setPicked] = useState<Record<number, { condition: MarketCondition; price: string }>>({});
  const [city, setCity] = useState("İstanbul");
  const [district, setDistrict] = useState("");
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>("ikisi");
  const [filter, setFilter] = useState("");
  const shown = useMemo(() => volumes.filter((v) => !filter || v.seriesTitle.toLocaleLowerCase("tr").includes(filter.toLocaleLowerCase("tr"))), [volumes, filter]);
  const count = Object.keys(picked).length;

  const suggest = (v: Vol, c: MarketCondition) => {
    const s = suggestFairUsedPrice(v.retailPrice ?? v.paidPrice, c, 1);
    return s ? String(Math.round(s.ideal / 100)) : "";
  };
  const toggle = (v: Vol) => setPicked((p) => {
    if (p[v.volumeId]) { const { [v.volumeId]: _, ...rest } = p; return rest; }
    if (Object.keys(p).length >= max) return p;
    return { ...p, [v.volumeId]: { condition: "cok_iyi", price: suggest(v, "cok_iyi") } };
  });

  const submit = () => run(
    () => bulkCreateAction(Object.entries(picked).map(([id, x]) => ({ volumeId: Number(id), condition: x.condition, priceTl: Number(x.price) })), { city, district, deliveryMode }),
    (r) => `${r.created} ilan yayınlandı!${r.errors.length ? ` Atlananlar: ${r.errors.join("; ")}` : ""}`,
    () => setPicked({}),
  );

  if (!volumes.length) {
    return <p className="mag-panel p-6 text-sm">Kitaplığında satışa uygun cilt yok. <Link className="book-a" href="/kitapligim">Kitaplığına cilt ekle</Link> veya <Link className="book-a" href="/ikinci-el/sat">tek ilan ver</Link>.</p>;
  }
  return (
    <div className="space-y-5">
      <div className="mag-panel grid gap-3 p-4 sm:grid-cols-4">
        <select value={city} onChange={(e) => setCity(e.target.value)} className="mag-select">{TURKEY_CITIES.map((c) => <option key={c}>{c}</option>)}</select>
        <input type="text" value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="İlçe (isteğe bağlı)" className="mag-input" />
        <select value={deliveryMode} onChange={(e) => setDeliveryMode(e.target.value as DeliveryMode)} className="mag-select">
          {(Object.keys(DELIVERY_MODES) as DeliveryMode[]).map((k) => <option key={k} value={k}>{DELIVERY_MODES[k].label}</option>)}
        </select>
        <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Seri filtrele" className="mag-input" />
      </div>
      <p className="text-xs text-muted">Tek seferde en fazla {max} cilt{!isPro && " (Pro Dükkan ile 50)"}. Başlık ve açıklama her cilt için otomatik yazılır; sonradan panelden fotoğraf ekleyebilirsin.</p>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((v) => {
          const p = picked[v.volumeId];
          return (
            <li key={v.volumeId} className={`mag-panel space-y-2 p-3 text-xs ${p ? "outline-[3px] outline-[var(--mag-yellow,#ffd23f)]" : ""}`}>
              <label className="flex cursor-pointer items-center gap-2 font-extrabold">
                <input type="checkbox" checked={Boolean(p)} onChange={() => toggle(v)} />
                {v.seriesTitle} {v.label ?? v.number}. Cilt
              </label>
              <p className="text-muted">{v.retailPrice ? `Sıfırı en ucuz ${formatPrice(v.retailPrice)}` : "Sıfırı stokta yok (nadir olabilir)"}</p>
              {p && (
                <div className="flex gap-2">
                  <select value={p.condition} onChange={(e) => { const c = e.target.value as MarketCondition; setPicked((x) => ({ ...x, [v.volumeId]: { condition: c, price: suggest(v, c) || p.price } })); }} className="mag-select flex-1 text-xs">
                    {(Object.keys(CONDITIONS) as MarketCondition[]).map((k) => <option key={k} value={k}>{CONDITIONS[k].short}</option>)}
                  </select>
                  <input type="number" min={20} required value={p.price} onChange={(e) => setPicked((x) => ({ ...x, [v.volumeId]: { ...p, price: e.target.value } }))} className="mag-input w-24 text-xs" aria-label="Fiyat (TL)" />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="sticky bottom-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--glass-border)] bg-bg p-3">
        <span className="text-sm font-bold">{count} cilt seçildi</span>
        <button type="button" disabled={pending || !count || Object.values(picked).some((x) => !x.price)} onClick={submit} className="btn-primary text-sm disabled:opacity-50">
          {pending ? "Yayınlanıyor…" : `${count} ilanı yayınla`}
        </button>
      </div>
      <Flash msg={msg} />
    </div>
  );
}
