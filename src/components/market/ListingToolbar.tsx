"use client";
import { useState } from "react";
import { reportAction, toggleFavoriteAction, toggleFollowAction } from "@/app/ikinci-el/actions";
import { REPORT_REASONS } from "@/lib/market-shared";
import { Flash, useMarketAction } from "./useMarketAction";

/** Favori, paylaş ve şikayet et düğmeleri. */
export function ListingToolbar({ listingId, title, isLoggedIn, isOwner, favorited, favoriteCount }: {
  listingId: number; title: string; isLoggedIn: boolean; isOwner: boolean; favorited: boolean; favoriteCount: number;
}) {
  const { pending, msg, run } = useMarketAction();
  const [fav, setFav] = useState(favorited);
  const [count, setCount] = useState(favoriteCount);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<string>("yaniltici");
  const [details, setDetails] = useState("");

  const share = async () => {
    const url = window.location.href.split("?")[0];
    if (navigator.share) await navigator.share({ title, url }).catch(() => {});
    else await navigator.clipboard?.writeText(url).catch(() => {});
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {!isOwner && (
          <button
            type="button"
            disabled={pending || !isLoggedIn}
            title={isLoggedIn ? undefined : "Favoriye eklemek için giriş yap"}
            onClick={() => run(() => toggleFavoriteAction(listingId), undefined, (r) => { setFav(r.favorited); setCount((c) => c + (r.favorited ? 1 : -1)); })}
            className={`glass-btn text-xs ${fav ? "text-price" : ""}`}
            aria-pressed={fav}
          >
            {fav ? "♥ Favorimde" : "♡ Favoriye ekle"} {count > 0 ? `(${count})` : ""}
          </button>
        )}
        <button type="button" onClick={share} className="glass-btn text-xs">Paylaş</button>
        {isLoggedIn && !isOwner && (
          <button type="button" onClick={() => setReporting((v) => !v)} className="glass-btn text-xs text-muted">Bildir</button>
        )}
      </div>
      {!isOwner && !fav && isLoggedIn && <p className="text-[11px] text-muted">Favoriye eklersen fiyat düştüğünde veya satıcı sana özel fiyat verdiğinde haber alırsın.</p>}
      {reporting && (
        <form
          onSubmit={(e) => { e.preventDefault(); run(() => reportAction(listingId, reason, details), "Bildirimin alındı. Ekibimiz inceleyecek, teşekkürler!", () => setReporting(false)); }}
          className="space-y-2 rounded-2xl border border-line bg-bg p-3"
        >
          <select value={reason} onChange={(e) => setReason(e.target.value)} className="mag-select w-full text-xs">
            {Object.entries(REPORT_REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <input type="text" maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Ayrıntı (isteğe bağlı)" className="mag-input w-full text-xs" />
          <button type="submit" disabled={pending} className="btn-primary w-full text-xs">Gönder</button>
        </form>
      )}
      <Flash msg={msg} />
    </div>
  );
}

export function FollowSellerButton({ sellerId, following, isLoggedIn }: { sellerId: string; following: boolean; isLoggedIn: boolean }) {
  const { pending, msg, run } = useMarketAction();
  const [on, setOn] = useState(following);
  if (!isLoggedIn) return null;
  return (
    <>
      <button type="button" disabled={pending} onClick={() => run(() => toggleFollowAction(sellerId), undefined, (r) => setOn(r.following))} className={`glass-btn text-xs ${on ? "text-drop" : ""}`}>
        {on ? "✓ Takip ediliyor" : "+ Satıcıyı takip et"}
      </button>
      <Flash msg={msg} />
    </>
  );
}
