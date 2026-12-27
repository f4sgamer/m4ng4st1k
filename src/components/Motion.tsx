"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

/** Rafa cilt eklendiğinde yayınlanır; alt bardaki Kitaplığım simgesi zıplar. */
export const SHELF_ADDED_EVENT = "mangastik:rafa-eklendi";

const BURST = "button, .btn-primary, .glass-btn, .mag-go, .mag-in1, .chip, .tab";
const TILT = ".mag-it, .mag-sets a";

/**
 * Sitenin tek hareket denetleyicisi. Bütün etkiler belge düzeyindeki birkaç dinleyiciyle çalışır;
 * kart ve düğme başına ayrı dinleyici ya da React durumu yoktur.
 */
export function Motion() {
  const pathname = usePathname();
  const search = useSearchParams();

  // Yeni sayfa ekrana geldi: üstteki geçiş çizgisini kapat.
  useEffect(() => {
    delete document.documentElement.dataset.nav;
  }, [pathname, search]);

  useEffect(() => {
    const root = document.documentElement;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
    let navTimer: ReturnType<typeof setTimeout> | undefined;

    // Dokunulan düğmenin çevresinde manga vurgu çizgileri
    const onDown = (e: PointerEvent) => {
      root.dataset.touched = "";
      if (e.button !== 0 || !(e.target instanceof Element)) return;
      const el = e.target.closest<HTMLElement>(BURST);
      if (!el || el.matches(":disabled") || el.closest(".yp")) return;
      const fx = document.createElement("i");
      fx.className = "fx-burst";
      fx.style.left = `${e.clientX}px`;
      fx.style.top = `${e.clientY}px`;
      fx.addEventListener("animationend", () => fx.remove());
      document.body.append(fx);
    };

    // Kaydırma başladıysa bu bir basış değildi: çizgileri kaldır.
    const onCancel = () => document.querySelectorAll(".fx-burst").forEach((x) => x.remove());

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented && !(e.target instanceof Element && e.target.closest("a"))) return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !(e.target instanceof Element)) return;
      const a = e.target.closest("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download") || a.origin !== location.origin) return;
      if (a.pathname === location.pathname && a.search === location.search) return;
      if (a.pathname.startsWith("/api/") || a.pathname.startsWith("/git/")) return;
      root.dataset.nav = "";
      clearTimeout(navTimer);
      navTimer = setTimeout(() => delete root.dataset.nav, 9000);
    };

    // Fare kapağın neresindeyse kapak o yöne eğilir; kare başına en fazla bir yazma.
    let raf = 0;
    let last: PointerEvent | null = null;
    const tilt = () => {
      raf = 0;
      if (!(last?.target instanceof Element)) return;
      const card = last.target.closest<HTMLElement>(TILT);
      const box = card?.querySelector<HTMLElement>(".mag-cv, .mag-top");
      if (!card || !box) return;
      const r = card.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (last.clientX - r.left) / r.width)) - 0.5;
      const y = Math.min(1, Math.max(0, (last.clientY - r.top) / Math.max(1, box.offsetHeight))) - 0.5;
      box.style.setProperty("--ry", `${(x * 16).toFixed(1)}deg`);
      box.style.setProperty("--rx", `${(y * -10).toFixed(1)}deg`);
      box.style.setProperty("--gx", `${(x * 90).toFixed(0)}`);
    };
    const onMove = (e: PointerEvent) => {
      last = e;
      raf ||= requestAnimationFrame(tilt);
    };

    addEventListener("pointerdown", onDown, { passive: true });
    addEventListener("pointercancel", onCancel, { passive: true });
    addEventListener("click", onClick);
    if (fine) addEventListener("pointermove", onMove, { passive: true });
    return () => {
      removeEventListener("pointerdown", onDown);
      removeEventListener("pointercancel", onCancel);
      removeEventListener("click", onClick);
      removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
      clearTimeout(navTimer);
    };
  }, []);

  return <div className="fx-nav" aria-hidden />;
}
