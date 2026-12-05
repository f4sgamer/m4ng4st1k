"use client";
import { useMemo, useState } from "react";
import { calculateMangastikFees } from "@/lib/market-shared";
import { formatPrice } from "@/lib/text";

const PRESETS = [100, 150, 250, 500, 1200, 2500];
const SAMPLE_ROWS = [100, 150, 250, 500, 1000, 2500];

/** Şeffaf Mangastik İkinci El Ücret & Kazanç Hesaplayıcısı. */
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
    <div className="space-y-6">
      <div className="mag-panel-hard p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold tracking-wide text-accent2 uppercase">Şeffaf Ücret Hesaplayıcı</p>
            <h2 className="mt-1 font-display text-2xl">
              İlan fiyatı: <span className="text-price">{formatPrice(priceTl * 100)}</span>
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriceTl(p)}
                className={`tab min-h-10 px-3 text-xs ${priceTl === p ? "tab-on" : ""}`}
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
            className="w-full accent-[var(--mag-cover-bg)]"
          />
          <div className="mt-1 flex justify-between text-xs font-bold text-muted">
            <span>50 TL</span>
            <span>500 TL</span>
            <span>1.500 TL</span>
            <span>3.000 TL</span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t-2 border-line pt-4 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-muted">Teslimat:</span>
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
              <span className="font-bold text-muted">Paket:</span>
              {[
                [1, "1–2 cilt (39,90 TL)"],
                [4, "3–8 cilt (59,90 TL)"],
                [10, "9+ cilt (89,90 TL)"],
              ].map(([n, label]) => (
                <button
                  key={String(n)}
                  type="button"
                  onClick={() => setVolumes(Number(n))}
                  className={`tab text-xs ${volumes === n ? "tab-on" : ""}`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {delivery === "kargo" && (
            <div className="flex items-center gap-3 font-bold">
              <label className="flex min-h-10 cursor-pointer items-center gap-1.5">
                <input type="radio" checked={shippingPayer === "alici"} onChange={() => setShippingPayer("alici")} className="accent-(--c-accent)" />
                Kargo alıcıya
              </label>
              <label className="flex min-h-10 cursor-pointer items-center gap-1.5">
                <input type="radio" checked={shippingPayer === "satici"} onChange={() => setShippingPayer("satici")} className="accent-(--c-accent)" />
                Kargo satıcıya
              </label>
            </div>
          )}
        </div>

        {/* Satıcı ve Alıcı Döküm Kartları */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="border-2 border-[var(--mag-border)] bg-[var(--mag-gn-bg)] p-4 text-[var(--mag-gn-ink)]">
            <p className="text-xs font-extrabold uppercase tracking-wide">Satıcı Özeti</p>
            <p className="mag-price mt-1 text-3xl">{formatPrice(fees.sellerNet)}</p>
            <p className="text-xs font-medium opacity-85">Satış sonunda satıcıya net geçecek tutar</p>
            <dl className="mt-3 space-y-1 border-t-2 border-current/25 pt-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="opacity-85">İlan fiyatı</dt>
                <dd className="font-bold">{formatPrice(fees.itemPrice)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="opacity-85">Satıcı komisyonu (%5 · min 7,50 / tavan 125 TL)</dt>
                <dd className="font-bold">-{formatPrice(fees.sellerCommission)}</dd>
              </div>
              {delivery === "kargo" && shippingPayer === "satici" && (
                <div className="flex justify-between">
                  <dt className="opacity-85">{fees.shippingLabel}</dt>
                  <dd className="font-bold">-{formatPrice(fees.shippingFee)}</dd>
                </div>
              )}
            </dl>
          </div>

          <div className="border-2 border-[var(--mag-border)] bg-bg p-4">
            <p className="text-xs font-extrabold tracking-wide text-accent2 uppercase">Alıcı Özeti</p>
            <p className="mag-price mt-1 text-3xl text-price">{formatPrice(fees.buyerTotal)}</p>
            <p className="text-xs text-muted">Alıcının ödeme ekranında göreceği toplam tutar</p>
            <dl className="mt-3 space-y-1 border-t-2 border-line pt-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-muted">Ürün bedeli</dt>
                <dd className="font-bold">{formatPrice(fees.itemPrice)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Alıcı güvence bedeli (%4,9 + 4,90 · tavan 79 TL)</dt>
                <dd className="font-bold">+{formatPrice(fees.buyerProtectionFee)}</dd>
              </div>
              {delivery === "kargo" && shippingPayer === "alici" && (
                <div className="flex justify-between">
                  <dt className="text-muted">{fees.shippingLabel}</dt>
                  <dd className="font-bold">+{formatPrice(fees.shippingFee)}</dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      </div>

      {/* Örnek Fiyat Basamakları — Mobilde kart, masaüstünde tablo */}
      <div className="mag-panel p-4 sm:p-5">
        <h3 className="mb-3.5 font-display text-lg">Örnek fiyatlarda şeffaf Mangastik tarifesi (Güvenli Kargo)</h3>

        {/* Mobil kartlar */}
        <ul className="grid gap-3 sm:hidden">
          {SAMPLE_ROWS.map((tl) => {
            const r = calculateMangastikFees(tl * 100, tl >= 400 ? 4 : 1, "kargo", "alici");
            return (
              <li key={tl} className="border-2 border-[var(--mag-border)] bg-bg p-3 text-xs">
                <div className="flex items-baseline justify-between gap-2 border-b border-line pb-2">
                  <span className="mag-price text-lg text-ink">{formatPrice(r.itemPrice)}</span>
                  <span className="mag-badge mag-badge-ok">%100 İade ✓</span>
                </div>
                <dl className="mt-2 space-y-1">
                  <div className="flex justify-between">
                    <dt className="text-muted">Satıcı komisyonu</dt>
                    <dd className="font-bold">{formatPrice(r.sellerCommission)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">Satıcı net kazanç</dt>
                    <dd className="mag-price text-sm text-drop">{formatPrice(r.sellerNet)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">Alıcı güvencesi</dt>
                    <dd className="font-bold">{formatPrice(r.buyerProtectionFee)}</dd>
                  </div>
                </dl>
              </li>
            );
          })}
        </ul>

        {/* Masaüstü tablo */}
        <div className="hidden overflow-x-auto sm:block">
          <table className="adm">
            <thead>
              <tr>
                <th>İlan Fiyatı</th>
                <th>Satıcı Komisyonu (%5)</th>
                <th>Satıcı Net Kazanç</th>
                <th>Alıcı Güvence Bedeli</th>
                <th>İadede Güvence İadesi</th>
              </tr>
            </thead>
            <tbody>
              {SAMPLE_ROWS.map((tl) => {
                const r = calculateMangastikFees(tl * 100, tl >= 400 ? 4 : 1, "kargo", "alici");
                return (
                  <tr key={tl}>
                    <td className="mag-price text-base">{formatPrice(r.itemPrice)}</td>
                    <td className="font-semibold text-muted">{formatPrice(r.sellerCommission)}</td>
                    <td className="mag-price text-base text-drop">{formatPrice(r.sellerNet)}</td>
                    <td className="font-semibold">{formatPrice(r.buyerProtectionFee)}</td>
                    <td>
                      <span className="mag-badge mag-badge-ok">%100 İade Garantili ✓</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
