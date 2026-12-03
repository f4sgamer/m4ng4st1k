"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatPrice } from "@/lib/text";
import type { MineApi } from "./useMine";

/** "149,90" → 14990 kuruş */
export function parseTl(v: string): number | null {
  const t = v.trim().replace(/\s|₺|tl/gi, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  return /^\d{1,6}(\.\d{1,2})?$/.test(t) && Number(t) > 0 ? Math.round(Number(t) * 100) : null;
}

/** Kitap sayfasındaki alarm ve koleksiyon satırı */
export function BookActions({ volumeId, slug, best, api }: { volumeId: number; slug: string; best: number | null; api: MineApi }) {
  const [open, setOpen] = useState(false);
  const [bad, setBad] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { mine, error, setOwned, setAlert, clearError } = api;
  useEffect(() => { if (open) input.current?.select(); }, [open]);
  const toLogin = `/giris?don=${encodeURIComponent(`/manga/${slug}`)}`;
  if (!mine) return <p className="book-acts"><Link href={toLogin} className="book-a">Fiyat alarmı kur</Link><Link href={toLogin} className="book-a">Koleksiyonuma ekle</Link></p>;
  const target = mine.alerts[volumeId];
  return (
    <div className="book-acts">
      <button type="button" className="book-a" aria-expanded={open} onClick={() => { clearError(); setBad(false); setOpen(!open); }}>{target ? `Alarm: ${formatPrice(target)}` : "Fiyat alarmı kur"}</button>
      <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" className="size-4 accent-(--stamp)" checked={mine.owned.includes(volumeId)} onChange={(e) => setOwned(volumeId, e.target.checked)} />Bu cilt bende var</label>
      {open && (
        <form className="alarm" onKeyDown={(e) => e.key === "Escape" && setOpen(false)} onSubmit={async (e) => {
          e.preventDefault();
          const t = parseTl(input.current?.value ?? "");
          if (t === null) { setBad(true); return; }
          if (await setAlert(volumeId, t)) setOpen(false);
        }}>
          <label htmlFor="hedef">Fiyat şu tutara inince haber ver</label>
          <div className="flex flex-wrap gap-2">
            <input id="hedef" ref={input} inputMode="decimal" maxLength={12} defaultValue={((target ?? (best ? Math.max(100, Math.floor((best * 0.9) / 500) * 500) : 10000)) / 100).toFixed(2).replace(".", ",")} />
            <span className="self-center">TL</span>
            <button className="alarm-ok">Kaydet</button>
            {target && <button type="button" className="book-a" onClick={async () => { if (await setAlert(volumeId, null)) setOpen(false); }}>Kaldır</button>}
            <button type="button" className="book-a" onClick={() => setOpen(false)}>Vazgeç</button>
          </div>
          {bad && <p role="alert">Geçerli bir tutar yaz, örneğin 149,90</p>}
        </form>
      )}
      {error && <p role="alert" className="alarm-err">{error}</p>}
    </div>
  );
}
