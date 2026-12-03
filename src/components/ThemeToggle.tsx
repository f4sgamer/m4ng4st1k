"use client";

export function ThemeToggle() {
  const toggle = () => {
    const el = document.documentElement;
    const next = el.dataset.theme === "dark" ? "light" : "dark";
    el.dataset.theme = next;
    try { localStorage.setItem("tema", next); } catch {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", next === "dark" ? "#11100F" : "#F6F3EE");
  };
  return (
    <button onClick={toggle} aria-label="Açık ve koyu tema arasında geçiş yap" className="grid size-10 cursor-pointer place-items-center rounded-full text-ink transition-colors hover:bg-black/8 dark:hover:bg-white/12">
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" /></svg>
    </button>
  );
}
