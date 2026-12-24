"use client";

/** Açık (gündüz dergisi) ve koyu (gece baskısı) tema anahtarı. */
export function ThemeToggle({ onCover = true }: { onCover?: boolean }) {
  const toggle = (e: React.MouseEvent) => {
    const el = document.documentElement;
    const r = e.currentTarget.getBoundingClientRect();
    if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return apply();
    // Yeni tema, düğmenin bulunduğu noktadan daire gibi yayılır.
    el.style.setProperty("--tx", `${r.left + r.width / 2}px`);
    el.style.setProperty("--ty", `${r.top + r.height / 2}px`);
    el.dataset.temaGecis = "";
    document.startViewTransition(apply).finished.finally(() => delete el.dataset.temaGecis);
  };
  const apply = () => {
    const el = document.documentElement;
    const next = el.dataset.theme === "dark" ? "light" : "dark";
    el.dataset.theme = next;
    try { localStorage.setItem("tema", next); } catch {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", next === "dark" ? "#0c0c17" : "#f7f7fa");
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Açık ve koyu tema arasında geçiş yap"
      title="Temayı değiştir (Açık / Koyu)"
      className={onCover ? "mag-theme-btn" : "glass-btn px-3 py-1.5 text-xs"}
    >
      {/* Açık temadayken Ay ikonu (koyu temaya geç) */}
      <span className="inline-flex items-center gap-1.5 dark:hidden">
        <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
        </svg>
        <span className={onCover ? "sr-only" : ""}>Koyu</span>
      </span>
      {/* Koyu temadayken Güneş ikonu (açık temaya geç) */}
      <span className="hidden items-center gap-1.5 dark:inline-flex">
        <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" />
        </svg>
        <span className={onCover ? "sr-only" : ""}>Açık</span>
      </span>
    </button>
  );
}
