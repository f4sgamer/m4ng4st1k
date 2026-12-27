"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Season } from "@/lib/season";

const PIECES = 14;

/** Sayfanın üst kısmındaki süs dizisi ve seyrek düşen parçalar. İçeriğin arkasında durur, tıklamayı engellemez. */
export function SeasonLayer({ season }: { season: Season }) {
  return (
    <div className="season" aria-hidden>
      <i className="season-string" />
      {season.piece && Array.from({ length: PIECES }, (_, i) => (
        <i
          key={i}
          className="season-piece"
          style={{
            left: `${(i * 37 + 5) % 100}%`,
            width: 9 + ((i * 5) % 8),
            backgroundImage: `url(/mevsim/${season.piece}-parca.svg)`,
            animationDuration: `${9 + ((i * 7) % 8)}s`,
            // Eksi gecikme: sayfa açıldığında parçalar zaten dağılmış olur.
            animationDelay: `${-((i * 5.3) % 17)}s`,
            ["--sway" as string]: `${(i % 2 ? -1 : 1) * (18 + ((i * 11) % 40))}px`,
            ["--hue" as string]: `${season.piece === "konfeti" ? (i * 67) % 360 : 0}deg`,
          }}
        />
      ))}
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Kapaktaki kısa kutlama; 31 Aralık'ta (Türkiye saati) yeni yıla geri sayar. */
export function SeasonMessage({ season }: { season: Season }) {
  const [text, setText] = useState<string | null>(null);
  const newYear = season.key === "yilbasi";
  useEffect(() => {
    if (!newYear) return;
    let counted = false;
    const tick = () => {
      const tr = new Date(Date.now() + 3 * 3_600_000); // Türkiye yıl boyu UTC+3
      if (tr.getUTCMonth() === 11 && tr.getUTCDate() === 31) {
        counted = true;
        setText(`Yeni yıla ${pad(23 - tr.getUTCHours())}:${pad(59 - tr.getUTCMinutes())}:${pad(59 - tr.getUTCSeconds())}`);
      } else if (counted) {
        setText(`Mutlu yıllar! Hoş geldin ${tr.getUTCFullYear()}`);
        clearInterval(id);
      }
    };
    const id = setInterval(tick, 1000);
    tick();
    return () => clearInterval(id);
  }, [newYear]);
  return <p className="season-msg">{text ?? season.message}</p>;
}

const EVENT = "susler-degisti";
const isOff = () => document.documentElement.dataset.susler === "kapali";
const subscribe = (cb: () => void) => {
  addEventListener(EVENT, cb);
  return () => removeEventListener(EVENT, cb);
};

/** Ziyaretçinin kendi cihazında süsleri kapatıp açması. */
export function SeasonToggle() {
  const off = useSyncExternalStore(subscribe, isOff, () => false);
  return (
    <button
      type="button"
      className="w-fit cursor-pointer underline underline-offset-4 hover:text-ink"
      onClick={() => {
        if (off) delete document.documentElement.dataset.susler;
        else document.documentElement.dataset.susler = "kapali";
        try {
          if (off) localStorage.removeItem("susler");
          else localStorage.setItem("susler", "kapali");
        } catch {}
        dispatchEvent(new Event(EVENT));
      }}
    >
      {off ? "Süslemeleri aç" : "Süslemeleri kapat"}
    </button>
  );
}
