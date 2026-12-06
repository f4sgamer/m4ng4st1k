"use client";
import Link from "next/link";
import { useState } from "react";
import { deleteSearchAction, saveSearchAction } from "@/app/ikinci-el/actions";
import { TURKEY_CITIES } from "@/lib/market-shared";
import { Flash, useMarketAction } from "./useMarketAction";

/** "Arıyorum" alarmı kur: eşleşen ilan açılınca e-posta + site içi bildirim. */
export function SavedSearchForm({ q = "", seriesId = null, volumeId = null, label, isLoggedIn = true, compact = false, back = "/ikinci-el" }: {
  q?: string; seriesId?: number | null; volumeId?: number | null; label?: string; isLoggedIn?: boolean; compact?: boolean; back?: string;
}) {
  const { pending, msg, run } = useMarketAction();
  const [query, setQuery] = useState(q);
  const [max, setMax] = useState("");
  const [city, setCity] = useState("");
  const [open, setOpen] = useState(!compact);
  if (!isLoggedIn) {
    return <Link href={`/giris?don=${encodeURIComponent(back)}`} className="glass-btn text-xs">🔔 {label ?? "Arama alarmı kur"} (giriş yap)</Link>;
  }
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="glass-btn text-xs">🔔 {label ?? "Bu arama için alarm kur"}</button>;
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); run(() => saveSearchAction({ q: query, seriesId, volumeId, maxPriceTl: max ? Number(max) : null, city: city || null }), "Alarm kuruldu! Eşleşen ilan gelince haber vereceğiz."); }}
      className="flex flex-wrap items-end gap-2"
    >
      {!seriesId && !volumeId && (
        <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ne arıyorsun? ör: berserk 12" className="mag-input min-w-48 flex-1 text-xs" required />
      )}
      {label && (seriesId || volumeId) && <span className="text-xs font-bold">{label}</span>}
      <input type="number" min={1} value={max} onChange={(e) => setMax(e.target.value)} placeholder="En fazla (TL)" className="mag-input w-28 text-xs" />
      <select value={city} onChange={(e) => setCity(e.target.value)} className="mag-select text-xs">
        <option value="">Tüm şehirler</option>
        {TURKEY_CITIES.map((c) => <option key={c}>{c}</option>)}
      </select>
      <button type="submit" disabled={pending} className="btn-primary text-xs">🔔 Alarm kur</button>
      <div className="basis-full"><Flash msg={msg} /></div>
    </form>
  );
}

export function DeleteSearchButton({ id }: { id: number }) {
  const { pending, run } = useMarketAction();
  return <button type="button" disabled={pending} onClick={() => run(() => deleteSearchAction(id))} className="glass-btn text-xs">Sil</button>;
}
