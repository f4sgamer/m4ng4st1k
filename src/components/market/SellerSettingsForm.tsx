"use client";
import Link from "next/link";
import { useState } from "react";
import { bulkRepriceAction, saveSellerSettingsAction } from "@/app/ikinci-el/actions";
import type { SellerSettings } from "@/lib/market-revenue";
import { Flash, useMarketAction } from "./useMarketAction";

export function SellerSettingsForm({ s }: { s: SellerSettings }) {
  const { pending, msg, run } = useMarketAction();
  const [shopName, setShopName] = useState(s.shopName ?? "");
  const [shopBio, setShopBio] = useState(s.shopBio ?? "");
  const [vacationDays, setVacationDays] = useState(s.onVacation && s.vacationUntil ? String(Math.max(1, Math.ceil((new Date(s.vacationUntil).getTime() - Date.now()) / 86_400_000))) : "0");
  const [vacationNote, setVacationNote] = useState(s.vacationNote ?? "");
  const [bundleMin, setBundleMin] = useState(String(s.bundleMin || 0));
  const [bundlePct, setBundlePct] = useState(String(s.bundlePct || 0));
  const [autoRenew, setAutoRenew] = useState(s.proAutoRenew);
  const [pct, setPct] = useState("-10");

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    run(() => saveSellerSettingsAction({
      shopName, shopBio, vacationDays: Number(vacationDays), vacationNote,
      bundleMin: Number(bundleMin), bundlePct: Number(bundlePct), proAutoRenew: autoRenew,
    }), "Ayarlar kaydedildi.");
  };

  return (
    <div className="space-y-6">
      <form onSubmit={save} className="space-y-6">
        <section className="mag-panel space-y-3 p-5">
          <h2 className="font-display text-lg">Tatil modu</h2>
          <p className="text-xs text-muted">Tatildeyken ilanların aramalarda gizlenir, sipariş ve teklif alınmaz. Süre bitince otomatik geri açılır.</p>
          <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
            <select value={vacationDays} onChange={(e) => setVacationDays(e.target.value)} className="mag-select">
              <option value="0">Kapalı</option>
              {[3, 7, 14, 30, 60].map((d) => <option key={d} value={d}>{d} gün</option>)}
            </select>
            <input type="text" maxLength={200} value={vacationNote} onChange={(e) => setVacationNote(e.target.value)} placeholder="Alıcılara not: ör. 15 Ağustos'ta dönüyorum" className="mag-input" />
          </div>
        </section>

        <section className="mag-panel space-y-3 p-5">
          <h2 className="font-display text-lg">Paket indirimi</h2>
          <p className="text-xs text-muted">Aynı siparişte birden fazla ilanını alana otomatik indirim. Alıcılar tek kargoda daha çok cilt alır, sen daha hızlı satarsın.</p>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <select value={bundleMin} onChange={(e) => setBundleMin(e.target.value)} className="mag-select">
              <option value="0">Kapalı</option>
              {[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}+ ilan alana</option>)}
            </select>
            <select value={bundlePct} onChange={(e) => setBundlePct(e.target.value)} className="mag-select" disabled={bundleMin === "0"}>
              {[0, 5, 10, 15, 20, 25, 30].map((n) => <option key={n} value={n}>%{n} indirim</option>)}
            </select>
          </div>
        </section>

        <section className="mag-panel space-y-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg">Dükkan profili</h2>
            {!s.isPro && <Link href="/ikinci-el/cuzdan#pro" className="mag-badge mag-badge-ink">PRO</Link>}
          </div>
          <input type="text" maxLength={40} disabled={!s.isPro} value={shopName} onChange={(e) => setShopName(e.target.value)} placeholder="Dükkan adı (ör. Kadıköy Manga Sahafı)" className="mag-input w-full disabled:opacity-50" />
          <textarea rows={3} maxLength={500} disabled={!s.isPro} value={shopBio} onChange={(e) => setShopBio(e.target.value)} placeholder="Dükkan açıklaman: paketleme özenin, gönderim günlerin, uzmanlık alanın…" className="mag-input w-full disabled:opacity-50" />
          {s.isPro && (
            <label className="flex items-center gap-2 text-xs font-bold">
              <input type="checkbox" checked={autoRenew} onChange={(e) => setAutoRenew(e.target.checked)} /> Pro Dükkan süresi bitince bakiyemden otomatik yenile
            </label>
          )}
          {!s.isPro && <p className="text-xs text-muted">Dükkan adı, açıklama ve “Pro Dükkan” rozeti için <Link className="book-a" href="/ikinci-el/cuzdan#pro">Pro'ya geç</Link>.</p>}
        </section>

        <button type="submit" disabled={pending} className="btn-primary text-sm">{pending ? "Kaydediliyor…" : "Ayarları kaydet"}</button>
      </form>

      <section className="mag-panel space-y-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg">Toplu fiyat güncelleme</h2>
          {!s.isPro && <span className="mag-badge mag-badge-ink">PRO</span>}
        </div>
        <p className="text-xs text-muted">Yayındaki tüm ilanlarına tek seferde yüzde indirim veya zam uygula. İndirimde favorileyenlere otomatik haber verilir.</p>
        <div className="flex flex-wrap items-center gap-2">
          <select value={pct} onChange={(e) => setPct(e.target.value)} className="mag-select" disabled={!s.isPro}>
            {[-30, -20, -15, -10, -5, 5, 10].map((n) => <option key={n} value={n}>{n > 0 ? `+%${n} zam` : `%${-n} indirim`}</option>)}
          </select>
          <button type="button" disabled={!s.isPro || pending} onClick={() => { if (confirm("Tüm yayındaki ilanlarının fiyatı değişecek. Emin misin?")) run(() => bulkRepriceAction(Number(pct)), (r) => `${r.changed} ilanın fiyatı güncellendi.`); }} className="glass-btn text-xs disabled:opacity-50">Uygula</button>
        </div>
      </section>
      <Flash msg={msg} />
    </div>
  );
}
