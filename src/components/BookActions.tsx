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
  const { mine, error, setOwned, setRead, setWish, setAlert, clearError } = api;
  useEffect(() => { if (open) input.current?.select(); }, [open]);
  const toLogin = `/giris?don=${encodeURIComponent(`/manga/${slug}`)}`;
  if (!mine) {
    return (
      <p className="book-acts">
        <Link href={toLogin} className="book-a">{best === null ? "Stoka girince haber ver" : "Fiyat alarmı kur"}</Link>
        <Link href={toLogin} className="book-a">Koleksiyonuma ekle</Link>
        <Link href={toLogin} className="book-a">İstek listeme ekle</Link>
      </p>
    );
  }
  const spec = mine.alerts[volumeId];
  const isOwned = mine.owned.includes(volumeId);
  const isRead = mine.read.includes(volumeId);
  const isWish = mine.wishlist.includes(volumeId);
  const isStockAlert = spec?.kind === "stock";
  return (
    <div className="book-acts">
      {best === null ? (
        <button type="button" className="book-a" onClick={() => { clearError(); void setAlert(volumeId, isStockAlert ? null : 0, isStockAlert ? "price" : "stock"); }}>
          {isStockAlert ? "Stok alarmı açık (kaldır)" : "Stoka girince haber ver"}
        </button>
      ) : (
        <button type="button" className="book-a" aria-expanded={open} onClick={() => { clearError(); setBad(false); setOpen(!open); }}>
          {spec?.kind === "price" ? `Alarm: ${formatPrice(spec.target)}` : "Fiyat alarmı kur"}
        </button>
      )}
      <label className="flex cursor-pointer items-center gap-1.5">
        <input type="checkbox" className="size-4 accent-(--stamp)" checked={isOwned} onChange={(e) => setOwned(volumeId, e.target.checked)} />Bende var
      </label>
      <label className="flex cursor-pointer items-center gap-1.5">
        <input type="checkbox" className="size-4 accent-(--stamp)" checked={isRead} onChange={(e) => setRead(volumeId, e.target.checked)} />Okudum
      </label>
      {!isOwned && (
        <button type="button" className="book-a" onClick={() => setWish(volumeId, !isWish)}>
          {isWish ? "İstek listemde ✓" : "İstiyorum"}
        </button>
      )}
      {open && (
        <form className="alarm" onKeyDown={(e) => e.key === "Escape" && setOpen(false)} onSubmit={async (e) => {
          e.preventDefault();
          const t = parseTl(input.current?.value ?? "");
          if (t === null) { setBad(true); return; }
          if (await setAlert(volumeId, t, "price")) setOpen(false);
        }}>
          <label htmlFor="hedef">Fiyat şu tutara inince haber ver</label>
          <div className="flex flex-wrap gap-2">
            <input id="hedef" ref={input} inputMode="decimal" maxLength={12} defaultValue={(((spec?.kind === "price" ? spec.target : null) ?? (best ? Math.max(100, Math.floor((best * 0.9) / 500) * 500) : 10000)) / 100).toFixed(2).replace(".", ",")} />
            <span className="self-center">TL</span>
            <button className="alarm-ok">Kaydet</button>
            {spec && <button type="button" className="book-a" onClick={async () => { if (await setAlert(volumeId, null)) setOpen(false); }}>Kaldır</button>}
            <button type="button" className="book-a" onClick={() => setOpen(false)}>Vazgeç</button>
          </div>
          {bad && <p role="alert">Geçerli bir tutar yaz, örneğin 149,90</p>}
        </form>
      )}
      {error && <p role="alert" className="alarm-err">{error}</p>}
    </div>
  );
}
