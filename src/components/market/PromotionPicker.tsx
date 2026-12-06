"use client";
import Link from "next/link";
import { buyPromotionAction } from "@/app/ikinci-el/actions";
import { PROMOTION_PACKAGES } from "@/lib/market-shared";
import { formatPrice } from "@/lib/text";
import { Flash, useMarketAction } from "./useMarketAction";

/** Öne çıkarma paketi seçimi ve bakiyeden ödeme. */
export function PromotionPicker({ listingId, balance, freeBumps, showcaseFull, hasSeries }: {
  listingId: number; balance: number; freeBumps: number; showcaseFull: boolean; hasSeries: boolean;
}) {
  const { pending, msg, run } = useMarketAction();
  return (
    <div className="space-y-4">
      <Flash msg={msg} />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PROMOTION_PACKAGES.map((p) => {
          const free = p.key === "yenile" && freeBumps > 0;
          const blocked = (p.kinds.includes("vitrin") && showcaseFull) || (p.kinds.includes("seri") && !hasSeries);
          const short = !free && balance < p.priceKurus;
          return (
            <li key={p.key} className={`mag-panel flex flex-col gap-3 p-5 ${p.key === "super" ? "outline-[3px] outline-[var(--mag-yellow,#ffd23f)]" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-lg">{p.label}</h3>
                {p.badge && <span className="mag-badge mag-badge-yl">{p.badge}</span>}
              </div>
              <p className="flex-1 text-xs text-muted">{p.desc}</p>
              <p className="flex items-baseline gap-2">
                <span className="mag-price text-2xl text-price">{free ? "Ücretsiz" : formatPrice(p.priceKurus)}</span>
                {p.listKurus && <s className="text-xs text-muted">{formatPrice(p.listKurus)}</s>}
                {p.days > 0 && <span className="text-xs text-muted">/ {p.days} gün</span>}
              </p>
              {free && <p className="text-[11px] font-bold text-drop">Pro hakkın: {freeBumps} ücretsiz yenileme kaldı</p>}
              {blocked ? (
                <p className="text-xs font-bold text-muted">{p.kinds.includes("vitrin") && showcaseFull ? "Vitrin şu an dolu" : "İlan bir seriye bağlı değil"}</p>
              ) : short ? (
                <Link href="/ikinci-el/cuzdan" className="glass-btn text-xs">Bakiye yükle ({formatPrice(p.priceKurus - balance)} eksik)</Link>
              ) : (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => buyPromotionAction(listingId, p.key), (r) => (r.free ? "Ücretsiz yenileme kullanıldı, ilanın en üstte!" : `${p.label} aktif! İlanın şimdi öne çıkıyor.`))}
                  className="btn-primary text-xs disabled:opacity-50"
                >
                  {pending ? "İşleniyor…" : free ? "Ücretsiz yenile" : `${formatPrice(p.priceKurus)} öde ve öne çıkar`}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
