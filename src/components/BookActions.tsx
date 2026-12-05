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

const BellIcon = () => (
  <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
  </svg>
);

const BookIcon = ({ inShelf }: { inShelf: boolean }) => (
  <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {inShelf ? (
      <>
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
        <path d="M9.5 10.5l2 2 4-4" />
      </>
    ) : (
      <>
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
        <path d="M12 7v6M9 10h6" />
      </>
    )}
  </svg>
);

const HeartIcon = ({ active }: { active: boolean }) => (
  <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
  </svg>
);

/** Kitap sayfasındaki dış kutulu, hafif saydam etkileşimli işlem butonları */
export function BookActions({ volumeId, slug, best, api }: { volumeId: number; slug: string; best: number | null; api: MineApi }) {
  const [open, setOpen] = useState(false);
  const [bad, setBad] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { mine, error, setOwned, setWish, setAlert, clearError } = api;
  useEffect(() => { if (open) input.current?.select(); }, [open]);
  const toLogin = `/giris?don=${encodeURIComponent(`/manga/${slug}`)}`;

  if (!mine) {
    return (
      <div className="book-acts">
        <Link href={toLogin} className="glass-btn">
          <BellIcon />
          <span>{best === null ? "Stoka girince haber ver" : "Fiyat alarmı kur"}</span>
        </Link>
        <Link href={toLogin} className="glass-btn">
          <BookIcon inShelf={false} />
          <span>Kitaplığıma ekle</span>
        </Link>
        <Link href={toLogin} className="glass-btn">
          <HeartIcon active={false} />
          <span>İstek listeme ekle</span>
        </Link>
      </div>
    );
  }

  const spec = mine.alerts[volumeId];
  const isOwned = mine.owned.includes(volumeId);
  const isWish = mine.wishlist.includes(volumeId);
  const isStockAlert = spec?.kind === "stock";

  return (
    <div className="book-acts">
      {best === null ? (
        <button
          type="button"
          className={`glass-btn ${isStockAlert ? "glass-btn-active" : ""}`}
          onClick={() => {
            clearError();
            void setAlert(volumeId, isStockAlert ? null : 0, isStockAlert ? "price" : "stock");
          }}
        >
          <BellIcon />
          <span>{isStockAlert ? "Stok alarmı açık (kaldır)" : "Stoka girince haber ver"}</span>
        </button>
      ) : (
        <button
          type="button"
          className={`glass-btn ${spec?.kind === "price" ? "glass-btn-active" : ""}`}
          aria-expanded={open}
          onClick={() => {
            clearError();
            setBad(false);
            setOpen(!open);
          }}
        >
          <BellIcon />
          <span>{spec?.kind === "price" ? `Alarm: ${formatPrice(spec.target)}` : "Fiyat alarmı kur"}</span>
        </button>
      )}

      {isOwned ? (
        <button
          type="button"
          className="glass-btn glass-btn-danger"
          onClick={() => void setOwned(volumeId, false)}
        >
          <BookIcon inShelf />
          <span>Kitaplığımdan çıkar</span>
        </button>
      ) : (
        <button
          type="button"
          className="glass-btn"
          onClick={() => void setOwned(volumeId, true)}
        >
          <BookIcon inShelf={false} />
          <span>Kitaplığıma ekle</span>
        </button>
      )}

      {!isOwned && (
        <button
          type="button"
          className={`glass-btn ${isWish ? "glass-btn-active" : ""}`}
          onClick={() => void setWish(volumeId, !isWish)}
        >
          <HeartIcon active={isWish} />
          <span>{isWish ? "İstek listemde ✓" : "İstek listeme ekle"}</span>
        </button>
      )}

      {open && (
        <form
          className="alarm"
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
          onSubmit={async (e) => {
            e.preventDefault();
            const t = parseTl(input.current?.value ?? "");
            if (t === null) { setBad(true); return; }
            if (await setAlert(volumeId, t, "price")) setOpen(false);
          }}
        >
          <label htmlFor="hedef">Fiyat şu tutara inince haber ver</label>
          <div className="flex flex-wrap gap-2">
            <input
              id="hedef"
              ref={input}
              inputMode="decimal"
              maxLength={12}
              defaultValue={(((spec?.kind === "price" ? spec.target : null) ?? (best ? Math.max(100, Math.floor((best * 0.9) / 500) * 500) : 10000)) / 100).toFixed(2).replace(".", ",")}
            />
            <span className="self-center text-sm font-semibold">TL</span>
            <button className="alarm-ok cursor-pointer">Kaydet</button>
            {spec && (
              <button type="button" className="glass-btn glass-btn-danger min-h-11 text-xs" onClick={async () => { if (await setAlert(volumeId, null)) setOpen(false); }}>
                Kaldır
              </button>
            )}
            <button type="button" className="glass-btn min-h-11 text-xs" onClick={() => setOpen(false)}>Vazgeç</button>
          </div>
          {bad && <p role="alert" className="mt-2">Geçerli bir tutar yaz, örneğin 149,90</p>}
        </form>
      )}
      {error && <p role="alert" className="alarm-err">{error}</p>}
    </div>
  );
}
