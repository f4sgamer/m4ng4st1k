"use client";
import { useMemo, useState } from "react";
import { calculateMangastikFees } from "@/lib/market-shared";
import { formatPrice } from "@/lib/text";

const PRESETS = [100, 150, 250, 500, 1200, 2500];

/**
 * Şeffaf Mangastik İkinci El Ücret & Kazanç Hesaplayıcısı.
 * Marka adı vermeden yalnızca Mangastik'in kendi net, tavanlı ve gizli kesintisiz tarifesini hesaplar.
 */
export function CommissionCalculator() {
  const [priceTl, setPriceTl] = useState(200);
  const [volumes, setVolumes] = useState(1);
  const [delivery, setDelivery] = useState<"kargo" | "elden">("kargo");
  const [shippingPayer, setShippingPayer] = useState<"alici" | "satici">("alici");

  const fees = useMemo(
    () => calculateMangastikFees(priceTl * 100, volumes, delivery, shippingPayer),
    [priceTl, volumes, delivery, shippingPayer],
  );

  return (
    <div className="space-y-5">
      <div className="glass-strong p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-accent2 uppercase">Şeffaf Ücret Hesaplayıcı</p>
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

        <div className="mt-4">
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

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-muted">Teslimat:</span>
            <button
              type="button"
              onClick={() => setDelivery("kargo")}
              className={`tab text-xs ${delivery === "kargo" ? "tab-on" : ""}`}
            >
              Güvenli Kargo
            </button>
            <button
              type="button"
              onClick={() => setDelivery("elden")}
              className={`tab text-xs ${delivery === "elden" ? "tab-on" : ""}`}
            >
              Elden Teslim (%0)
            </button>
          </div>

          {delivery === "kargo" && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted">Paket:</span>
              {[
                [1, "1–2 cilt (39,90 TL)"],
                [4, "3–8 cilt (59,90 TL)"],
                [10, "9+ cilt (89,90 TL)"],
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
          )}

          {delivery === "kargo" && (
            <div className="flex items-center gap-3">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input type="radio" checked={shippingPayer === "alici"} onChange={() => setShippingPayer("alici")} />
                Kargo alıcıya
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input type="radio" checked={shippingPayer === "satici"} onChange={() => setShippingPayer("satici")} />
                Kargo satıcıya
              </label>
            </div>
          )}
        </div>

        {/* Satıcı ve Alıcı Döküm Kartları */}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-line bg-bg/65 p-4">
            <p className="text-xs font-semibold text-accent2">Satıcı Özeti</p>
            <p className="mt-1 font-mono text-3xl font-bold text-drop">{formatPrice(fees.sellerNet)}</p>
            <p className="text-xs text-muted">Satış sonunda satıcıya net geçecek tutar</p>
            <dl className="mt-3 space-y-1 border-t border-line pt-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-muted">İlan fiyatı</dt>
                <dd className="font-mono">{formatPrice(fees.itemPrice)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Satıcı komisyonu (%5 · min 7,50 / tavan 125 TL)</dt>
                <dd className="font-mono">-{formatPrice(fees.sellerCommission)}</dd>
              </div>
              {delivery === "kargo" && shippingPayer === "satici" && (
                <div className="flex justify-between">
                  <dt className="text-muted">{fees.shippingLabel}</dt>
                  <dd className="font-mono">-{formatPrice(fees.shippingFee)}</dd>
                </div>
              )}
            </dl>
          </div>

          <div className="rounded-2xl border border-line bg-bg/65 p-4">
            <p className="text-xs font-semibold text-accent2">Alıcı Özeti</p>
            <p className="mt-1 font-mono text-3xl font-bold text-price">{formatPrice(fees.buyerTotal)}</p>
            <p className="text-xs text-muted">Alıcının ödeme ekranında göreceği toplam tutar</p>
            <dl className="mt-3 space-y-1 border-t border-line pt-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-muted">Ürün bedeli</dt>
                <dd className="font-mono">{formatPrice(fees.itemPrice)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Alıcı güvence bedeli (%4,9 + 4,90 · tavan 79 TL)</dt>
                <dd className="font-mono">+{formatPrice(fees.buyerProtectionFee)}</dd>
              </div>
              {delivery === "kargo" && shippingPayer === "alici" && (
                <div className="flex justify-between">
                  <dt className="text-muted">{fees.shippingLabel}</dt>
                  <dd className="font-mono">+{formatPrice(fees.shippingFee)}</dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      </div>

      {/* Örnek Fiyat Basamakları Tablosu */}
      <div className="glass overflow-x-auto p-4 sm:p-5">
        <h3 className="mb-3 font-display text-lg font-semibold">Örnek fiyatlarda şeffaf Mangastik tarifesi (Güvenli Kargo)</h3>
        <table className="w-full min-w-[540px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line text-xs text-muted">
              <th className="py-2 pr-4">İlan Fiyatı</th>
              <th className="py-2 pr-4">Satıcı Komisyonu (%5)</th>
              <th className="py-2 pr-4">Satıcı Net Kazanç</th>
              <th className="py-2 pr-4">Alıcı Güvence Bedeli</th>
              <th className="py-2">İadede Güvence İadesi</th>
            </tr>
          </thead>
          <tbody>
            {[100, 150, 250, 500, 1000, 2500].map((tl) => {
              const r = calculateMangastikFees(tl * 100, tl >= 400 ? 4 : 1, "kargo", "alici");
              return (
                <tr key={tl} className="border-b border-line/70 last:border-0">
                  <td className="py-2.5 pr-4 font-mono font-semibold">{formatPrice(r.itemPrice)}</td>
                  <td className="py-2.5 pr-4 font-mono text-muted">{formatPrice(r.sellerCommission)}</td>
                  <td className="py-2.5 pr-4 font-mono font-bold text-drop">{formatPrice(r.sellerNet)}</td>
                  <td className="py-2.5 pr-4 font-mono">{formatPrice(r.buyerProtectionFee)}</td>
                  <td className="py-2.5 text-xs">
                    <span className="rounded-full bg-emerald-600/15 px-2.5 py-0.5 font-bold text-emerald-700 dark:text-emerald-300">
                      %100 İade Garantili ✓
                    </span>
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
