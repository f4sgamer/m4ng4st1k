"use client";
import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

/** Telefonda alttan açılan sayfa, geniş ekranda ortada pencere (ya da verilen noktada menü). */
export function Overlay({ title, onClose, at, children, bare = false }: {
  title: string; onClose: () => void; at?: { x: number; y: number } | null; children: React.ReactNode; bare?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close.current(); } };
    addEventListener("keydown", key, true);
    if (!box.current?.contains(document.activeElement)) box.current?.focus({ preventScroll: true });
    return () => { removeEventListener("keydown", key, true); before?.focus?.({ preventScroll: true }); };
  }, []);
  // Fareyle açılan menü ekranın dışına taşmaz.
  const style = at ? ({ "--mx": `${at.x}px`, "--my": `${at.y}px` } as React.CSSProperties) : undefined;
  return createPortal(
    <div className={`ch-over ${at ? "ch-over-at" : ""} ${bare ? "ch-over-bare" : ""}`} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className="ch-sheet" style={style}>
        {!at && !bare && (
          <div className="ch-sheet-hd">
            <b>{title}</b>
            <button type="button" className="ch-ic" onClick={onClose} aria-label="Kapat"><X /></button>
          </div>
        )}
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Tek emojili mesaj gelince birkaç kopyası yukarı süzülür. Yalnızca transform/opacity, bitince kendini siler. */
export function burst(host: HTMLElement | null, emoji: string) {
  if (!host || matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) return;
  const box = document.createElement("div");
  box.className = "ch-burst";
  box.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 12; i++) {
    const s = document.createElement("span");
    s.textContent = emoji;
    s.style.cssText = `left:${6 + Math.random() * 86}%;font-size:${20 + Math.random() * 22}px;animation-delay:${(Math.random() * 0.35).toFixed(2)}s;--r:${(Math.random() * 60 - 30).toFixed(0)}deg;--d:${(-240 - Math.random() * 220).toFixed(0)}px`;
    box.append(s);
  }
  host.append(box);
  setTimeout(() => box.remove(), 2400);
}
