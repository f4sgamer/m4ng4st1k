"use client";
import { useState } from "react";

/**
 * Spoiler kalkanı. Gizlenip gizlenmeyeceğine sunucu karar verir (okuyucunun okuma ilerlemesine göre);
 * gizliyse metin bulanık görünür ve tek tıkla açılır.
 */
export function SpoilerGate({ hidden, label, children }: { hidden: boolean; label: string | null; children: React.ReactNode }) {
  const [open, setOpen] = useState(!hidden);
  if (open) {
    return (
      <div>
        {label && <span className="mb-1 inline-block border-2 border-current px-1.5 text-[10px] font-extrabold tracking-wide uppercase opacity-70">⚠ {label}</span>}
        {children}
      </div>
    );
  }
  return (
    <div className="relative min-h-[5.5rem] py-1">
      <div aria-hidden className="pointer-events-none max-h-24 overflow-hidden pt-6 blur-[6px] select-none">
        {children}
      </div>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-center">
        <span className="bg-[var(--mag-ink,#15152b)] px-2 py-0.5 text-[11px] font-extrabold text-white">⚠ {label ?? "Spoiler"}</span>
        <button type="button" onClick={() => setOpen(true)} className="glass-btn text-xs">
          Yine de göster
        </button>
      </div>
    </div>
  );
}
