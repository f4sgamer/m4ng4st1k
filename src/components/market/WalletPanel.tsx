"use client";
import { useState } from "react";
import { cancelTopupAction, createTopupAction, redeemCouponAction, subscribeProAction } from "@/app/ikinci-el/actions";
import { PRO_PERKS, PRO_PLANS, TOPUP_OPTIONS_KURUS, topupBonus, type ProPlan } from "@/lib/market-shared";
import { formatPrice } from "@/lib/text";
import { Flash, useMarketAction } from "./useMarketAction";

type Topup = { id: number; amount: number; bonus: number; reference: string; status: string; createdAt: string };
const STATUS: Record<string, string> = { pending: "Ödeme bekleniyor", approved: "Onaylandı", rejected: "Reddedildi", cancelled: "İptal" };

export function TopupForm({ bank, topups }: { bank: { iban: string; name: string; bank: string | null } | null; topups: Topup[] }) {
  const { pending, msg, run } = useMarketAction();
  const [amount, setAmount] = useState<number>(TOPUP_OPTIONS_KURUS[1]);
  const [custom, setCustom] = useState("");
  const value = custom ? Math.round(Number(custom) * 100) : amount;
  const bonus = topupBonus(value || 0);
  const open = topups.filter((t) => t.status === "pending");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {TOPUP_OPTIONS_KURUS.map((k) => (
          <button key={k} type="button" onClick={() => { setAmount(k); setCustom(""); }} className={`tab text-xs ${!custom && amount === k ? "tab-on" : ""}`}>
            {formatPrice(k)}{topupBonus(k) ? ` +${formatPrice(topupBonus(k))} bonus` : ""}
          </button>
        ))}
        <input type="number" min={50} placeholder="Diğer tutar (TL)" value={custom} onChange={(e) => setCustom(e.target.value)} className="mag-input w-36 text-xs" />
      </div>
      <p className="text-xs text-muted">250 TL ve üzeri yüklemede %5, 500 TL'de %10, 1.000 TL'de %15 bonus bakiye.</p>
      <button type="button" disabled={pending || !value} onClick={() => run(() => createTopupAction(value / 100), (r) => `Talep oluşturuldu. Açıklamaya ${r.reference} yazarak havale/EFT yap.`)} className="btn-primary text-sm">
        {formatPrice(value || 0)} yükle{bonus ? ` (+${formatPrice(bonus)} bonus)` : ""}
      </button>
      <Flash msg={msg} />
      {open.length > 0 && (
        <div className="space-y-2">
          {open.map((t) => (
            <div key={t.id} className="rounded-2xl border border-[var(--glass-border)] bg-[var(--mag-yl-bg)] p-4 text-xs text-[var(--mag-yl-ink)]">
              <p className="font-extrabold">{formatPrice(t.amount)} yükleme talebi · Referans: <span className="font-mono text-sm">{t.reference}</span></p>
              {bank ? (
                <p className="mt-1">
                  Alıcı: <b>{bank.name}</b>{bank.bank ? ` (${bank.bank})` : ""} · IBAN: <span className="font-mono font-bold">{bank.iban}</span><br />
                  Açıklama kısmına mutlaka <b className="font-mono">{t.reference}</b> yaz. Ödeme ulaştığında bakiyen genellikle aynı gün yüklenir.
                </p>
              ) : (
                <p className="mt-1">Havale bilgileri yakında burada gösterilecek. Talebin kaydedildi; ekibimiz seninle iletişime geçecek.</p>
              )}
              <button type="button" disabled={pending} onClick={() => run(() => cancelTopupAction(t.id), "Talep iptal edildi.")} className="glass-btn mt-2 text-xs">Talebi iptal et</button>
            </div>
          ))}
        </div>
      )}
      {topups.some((t) => t.status !== "pending") && (
        <ul className="space-y-1 text-xs">
          {topups.filter((t) => t.status !== "pending").map((t) => (
            <li key={t.id} className="flex justify-between border-b border-line py-1">
              <span className="font-mono">{t.reference}</span>
              <span>{formatPrice(t.amount)}{t.bonus ? ` +${formatPrice(t.bonus)}` : ""} · {STATUS[t.status] ?? t.status}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function CouponForm() {
  const { pending, msg, run } = useMarketAction();
  const [code, setCode] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => redeemCouponAction(code), (r) => `${formatPrice(r.amount)} bakiyene eklendi!`, () => setCode("")); }} className="space-y-2">
      <div className="flex gap-2">
        <input type="text" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="KUPON KODU" className="mag-input flex-1 font-mono" maxLength={32} />
        <button type="submit" disabled={pending || !code} className="btn-primary text-xs">Kullan</button>
      </div>
      <Flash msg={msg} />
    </form>
  );
}

export function ProPlans({ isPro, proUntil, balance }: { isPro: boolean; proUntil: string | null; balance: number }) {
  const { pending, msg, run } = useMarketAction();
  return (
    <div className="space-y-4">
      {isPro && proUntil && <p className="text-sm font-bold text-drop">Pro Dükkan aktif · {new Date(proUntil).toLocaleDateString("tr-TR")} tarihine kadar (otomatik yenileme ayarlardan).</p>}
      <ul className="space-y-1.5 text-sm">
        {PRO_PERKS.map((p) => <li key={p}>✓ {p}</li>)}
      </ul>
      <div className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(PRO_PLANS) as ProPlan[]).map((k) => {
          const p = PRO_PLANS[k];
          return (
            <div key={k} className="mag-panel space-y-2 p-4">
              <p className="font-display text-lg">{p.label}</p>
              <p className="mag-price text-2xl text-price">{formatPrice(p.priceKurus)}</p>
              {k === "yillik" && <p className="text-xs font-bold text-drop">2 ay bedava (aylığa göre {formatPrice(PRO_PLANS.aylik.priceKurus * 12 - p.priceKurus)} tasarruf)</p>}
              <button
                type="button"
                disabled={pending || balance < p.priceKurus}
                onClick={() => run(() => subscribeProAction(k), `${p.label} ${isPro ? "uzatıldı" : "aktif"}!`)}
                className="btn-primary w-full text-xs disabled:opacity-50"
              >
                {balance < p.priceKurus ? `Bakiye yetersiz (${formatPrice(p.priceKurus - balance)} eksik)` : isPro ? "Süreyi uzat" : "Pro Dükkan'a geç"}
              </button>
            </div>
          );
        })}
      </div>
      <Flash msg={msg} />
    </div>
  );
}
