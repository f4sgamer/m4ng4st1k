"use client";
import { useEffect, useRef, useState } from "react";
import { SHELF_ADD_EVENT } from "../ShelfProgress";

export type LibrarySection = { id: string; label: string; count?: number; content: React.ReactNode };

/**
 * Kitaplık bölümleri. Bütün bölümler sayfayla birlikte gelir; sekme değişince sunucuya gidilmez,
 * yalnızca adres çubuğundaki ?bolum= güncellenir (paylaşılabilir ve yenilemeye dayanıklı).
 */
export function LibraryTabs({ sections, initial }: { sections: LibrarySection[]; initial?: string }) {
  const first = sections[0].id;
  const [active, setActive] = useState(sections.some((s) => s.id === initial) ? initial! : first);
  const barRef = useRef<HTMLDivElement>(null);
  const ids = sections.map((s) => s.id).join();

  useEffect(() => {
    // Sayfanın başka yerindeki "#paylas" gibi bağlantılar ve "Kitap ekle" düğmeleri doğru bölümü açar.
    const fromHash = () => {
      const h = location.hash.slice(1);
      if (ids.split(",").includes(h)) {
        setActive(h);
        barRef.current?.scrollIntoView({ block: "start" });
      }
    };
    const toShelf = () => setActive(first);
    fromHash();
    addEventListener("hashchange", fromHash);
    addEventListener(SHELF_ADD_EVENT, toShelf);
    return () => {
      removeEventListener("hashchange", fromHash);
      removeEventListener(SHELF_ADD_EVENT, toShelf);
    };
  }, [ids, first]);

  const pick = (id: string) => {
    setActive(id);
    const u = new URL(location.href);
    u.hash = "";
    if (id === first) u.searchParams.delete("bolum");
    else u.searchParams.set("bolum", id);
    history.replaceState(history.state, "", u);
    const bar = barRef.current;
    if (bar && bar.getBoundingClientRect().top < 0) bar.scrollIntoView({ block: "start" });
  };

  const onKey = (e: React.KeyboardEvent) => {
    const i = sections.findIndex((s) => s.id === active);
    const to = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? sections.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    const next = sections[(to + sections.length) % sections.length].id;
    pick(next);
    document.getElementById(`sekme-${next}`)?.focus();
  };

  return (
    <div ref={barRef} className="lib-root">
      <div role="tablist" aria-label="Kitaplık bölümleri" className="lib-tabs" onKeyDown={onKey}>
        {sections.map((s) => (
          <button
            key={s.id}
            id={`sekme-${s.id}`}
            type="button"
            role="tab"
            aria-selected={active === s.id}
            aria-controls={`bolum-${s.id}`}
            tabIndex={active === s.id ? 0 : -1}
            onClick={() => pick(s.id)}
            className="lib-tab"
          >
            {s.label}
            {s.count ? <span className="lib-tab-n">{s.count}</span> : null}
          </button>
        ))}
      </div>
      {sections.map((s) => (
        <div key={s.id} id={`bolum-${s.id}`} role="tabpanel" aria-labelledby={`sekme-${s.id}`} hidden={active !== s.id} className="lib-panel">
          {s.content}
        </div>
      ))}
    </div>
  );
}
