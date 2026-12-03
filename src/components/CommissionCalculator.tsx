"use client";
import { useMemo, useState } from "react";
import { compareCompetitors } from "@/lib/market-shared";
import { formatPrice } from "@/lib/text";

const PRESETS = [100, 150, 250, 500, 1200, 2500];

/**
 * İnteraktif komisyon & kazanç karşılaştırma aracı (2026 resmi tarifeleriyle).
 * Mangastik vs Dolap, Gardrops, Sahibinden Param Güvende ve Letgo Cüzdanım Güvende.
 */
export function CommissionCalculator({ compact = false }: { compact?: boolean }) {
  const [priceTl, setPriceTl] = useState(200);
  const [volumes, setVolumes] = useState(1);

  const quotes = useMemo(() => compareCompetitors(priceTl * 100, volumes), [priceTl, volumes]);
  const mg = quotes[0];
  const avgOtherBuyer = Math.round(quotes.slice(1).reduce((s, q) => s + q.buyerTotal, 0) / 4);
  const bestSavings = Math.max(0, avgOtherBuyer - mg.buyerTotal);

  return (
    <div className="space-y-5">
      {/* Fiyat & Cilt Sayısı Kontrolleri */}
      <div className="glass-strong p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-accent2 uppercase">Canlı 2026 Tarife Kıyaslayıcı</p>
            <h2 className="mt-1 font-display text-2xl font-bold">
              İlan fiyatı: <span className="font-mono text-price">{formatPrice(priceTl * 100)}</span>
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriceTl(p)}
                className={`glass-pill cursor-pointer px-3 py-1 text-xs font-semibold ${
                  priceTl === p ? "!bg-accent !text-on-accent" : "text-muted"
                }`}
              >
                {p} TL
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-center">
          <div>
            <input
              type="range"
              min={50}
              max={3000}
              step={10}
              value={priceTl}
              onChange={(e) => setPriceTl(Number(e.target.value))}
              aria-label="İlan fiyatı (TL)"
              className="w-full accent-amber-700"
            />
            <div className="mt-1 flex justify-between text-[11px] text-muted">
              <span>50 TL</span>
              <span>500 TL</span>
              <span>1.500 TL</span>
              <span>3.000 TL</span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted">Paket:</span>
            {[
              [1, "1–2 cilt"],
              [4, "3–8 cilt set"],
              [10, "9+ cilt koli"],
            ].map(([n, label]) => (
              <button
                key={String(n)}
                type="button"
                onClick={() => setVolumes(Number(n))}
                className={`glass-pill cursor-pointer px-3 py-1 font-semibold ${
                  volumes === n ? "!bg-accent !text-on-accent" : "text-muted"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid gap-3 rounded-2xl border border-line bg-bg/60 p-4 sm:grid-cols-3">
          <div>
            <p className="text-xs text-muted">Mangastik satıcı net kazancı</p>
            <p className="font-mono text-2xl font-bold text-drop">{formatPrice(mg.sellerNet)}</p>
            <p className="text-[11px] text-muted">%0 satıcı komisyonu — kuruş kesinti yok</p>
          </div>
          <div>
            <p className="text-xs text-muted">Alıcı güvence bedeli (kargolu)</p>
            <p className="font-mono text-2xl font-bold">{formatPrice(mg.buyerFee)}</p>
            <p className="text-[11px] text-muted">%4,9 · tavan 49 TL · elden teslimde 0 TL</p>
          </div>
          <div>
            <p className="text-xs text-muted">Rakiplere göre alıcı avantajı</p>
            <p className="font-mono text-2xl font-bold text-accent2">
              {bestSavings > 0 ? `~${formatPrice(bestSavings)} daha uygun` : "En şeffaf oran"}
            </p>
            <p className="text-[11px] text-muted">İade olursa güvence bedeli %100 iade</p>
          </div>
        </div>
      </div>

      {/* Karşılaştırma Tablosu */}
      <div className="glass overflow-x-auto p-4 sm:p-5">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line text-xs text-muted">
              <th className="py-2.5 pr-4">Platform</th>
              <th className="py-2.5 pr-4">Satıcı Kesintisi</th>
              <th className="py-2.5 pr-4">Satıcı Net Kazanç</th>
              <th className="py-2.5 pr-4">Alıcı Güvence / Komisyon</th>
              <th className="py-2.5 pr-4">Alıcı Toplam (Kargo Dahil)</th>
              <th className="py-2.5">İadede Koruma İadesi</th>
            </tr>
          </thead>
          <tbody>
            {quotes.map((q) => {
              const isUs = q.id === "mangastik";
              return (
                <tr
                  key={q.id}
                  className={`border-b border-line/70 last:border-0 ${
                    isUs ? "bg-emerald-500/10 font-semibold" : ""
                  }`}
                >
                  <td className="py-3 pr-4">
                    <span className={isUs ? "font-bold text-emerald-700 dark:text-emerald-300" : ""}>{q.name}</span>
                    {!compact && <p className="mt-0.5 text-[11px] font-normal text-muted">{q.note}</p>}
                  </td>
                  <td className="py-3 pr-4 font-mono">
                    {q.sellerCommission + q.sellerShipping === 0 ? (
                      <span className="text-drop">0,00 TL (%0)</span>
                    ) : (
                      <span className="text-price">
                        -{formatPrice(q.sellerCommission + q.sellerShipping)}
                        {q.sellerShipping > 0 && <span className="block text-[10px] text-muted">(kargo dahil)</span>}
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-4 font-mono">{formatPrice(q.sellerNet)}</td>
                  <td className="py-3 pr-4 font-mono">{formatPrice(q.buyerFee)}</td>
                  <td className="py-3 pr-4 font-mono">{formatPrice(q.buyerTotal)}</td>
                  <td className="py-3 text-xs">
                    {q.refundsBuyerFeeOnReturn ? (
                      <span className="rounded-full bg-emerald-600/15 px-2.5 py-0.5 font-bold text-emerald-700 dark:text-emerald-300">
                        %100 İade Edilir ✓
                      </span>
                    ) : (
                      <span className="rounded-full bg-red-600/12 px-2.5 py-0.5 font-semibold text-red-700 dark:text-red-300">
                        İade Edilmez ✕
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
