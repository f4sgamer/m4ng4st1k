"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Ana sayfa için otomatik kayan yatay manga şeridi.
 * Fare üzerine gelince veya dokunulunca duraklar; ileri/geri cam butonlarıyla manuel de kaydırılabilir.
 */
export function AutoCarousel({
  children,
  speedPxPerSec = 28,
  ariaLabel,
}: {
  children: React.ReactNode;
  speedPxPerSec?: number;
  ariaLabel: string;
}) {
  const railRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(false);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [paused, setPaused] = useState(false);

  const pauseTemporarily = (ms = 4000) => {
    pausedRef.current = true;
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => {
      pausedRef.current = false;
    }, ms);
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) return;

    let raf = 0;
    let last = performance.now();
    let carry = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      const el = railRef.current;
      if (el && !pausedRef.current && !paused) {
        const maxScroll = el.scrollWidth - el.clientWidth;
        if (maxScroll > 20) {
          carry += speedPxPerSec * dt;
          if (carry >= 1) {
            const step = Math.floor(carry);
            carry -= step;
            if (el.scrollLeft + step >= maxScroll - 2) {
              el.scrollLeft = 0;
            } else {
              el.scrollLeft += step;
            }
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, [paused, speedPxPerSec]);

  const nudge = (dir: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    pauseTemporarily(5000);
    const amount = Math.max(260, Math.round(el.clientWidth * 0.72));
    if (dir > 0 && el.scrollLeft + el.clientWidth >= el.scrollWidth - 8) {
      el.scrollTo({ left: 0, behavior: "smooth" });
    } else if (dir < 0 && el.scrollLeft <= 8) {
      el.scrollTo({ left: el.scrollWidth, behavior: "smooth" });
    } else {
      el.scrollBy({ left: dir * amount, behavior: "smooth" });
    }
  };

  return (
    <div
      className="group/car relative"
      onMouseEnter={() => { pausedRef.current = true; }}
      onMouseLeave={() => { pausedRef.current = false; }}
      onFocusCapture={() => { pausedRef.current = true; }}
      onBlurCapture={() => { pausedRef.current = false; }}
    >
      <div
        ref={railRef}
        role="region"
        aria-label={ariaLabel}
        onTouchStart={() => pauseTemporarily(6000)}
        onWheel={() => pauseTemporarily(4500)}
        className="no-scrollbar flex gap-3.5 overflow-x-auto pb-2 pt-1 md:gap-5"
      >
        {children}
      </div>

      {/* Masaüstü sol/sağ kaydırma ve duraklatma cam butonları */}
      <button
        type="button"
        onClick={() => nudge(-1)}
        aria-label="Sola kaydır"
        className="glass-btn absolute top-1/2 -left-2 z-20 hidden h-10 w-10 -translate-y-1/2 rounded-full p-0 text-lg opacity-0 shadow-md transition-opacity group-hover/car:opacity-100 md:inline-flex"
      >
        ‹
      </button>
      <button
        type="button"
        onClick={() => nudge(1)}
        aria-label="Sağa kaydır"
        className="glass-btn absolute top-1/2 -right-2 z-20 hidden h-10 w-10 -translate-y-1/2 rounded-full p-0 text-lg opacity-0 shadow-md transition-opacity group-hover/car:opacity-100 md:inline-flex"
      >
        ›
      </button>
      <div className="mt-1.5 flex items-center justify-end gap-1.5 md:hidden">
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          className="glass-btn rounded-full px-2.5 py-1 text-[11px]"
          aria-label={paused ? "Otomatik kaydırmayı başlat" : "Otomatik kaydırmayı duraklat"}
        >
          {paused ? "▶ Devam" : "⏸ Duraklat"}
        </button>
      </div>
    </div>
  );
}
