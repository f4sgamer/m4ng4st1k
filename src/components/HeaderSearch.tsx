"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { SearchSuggestion } from "@/db/queries";
import { formatPrice, volumeName } from "@/lib/text";

type Row = { key: string; href: string; label: string; sub: string; price?: string };

/**
 * Üst bardaki kompakt arama düğmesi: varsayılan olarak küçük durur,
 * tıklandığında yumuşakça genişleyip canlı arama önerilerini gösterir.
 */
export function HeaderSearch() {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [q, setQ] = useState("");
  const [data, setData] = useState<SearchSuggestion | null>(null);
  const [active, setActive] = useState(-1);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (expanded) {
      const t = setTimeout(() => inputRef.current?.focus(), 40);
      return () => clearTimeout(t);
    }
  }, [expanded]);

  useEffect(() => {
    const trimmed = q.trim();
    if (!expanded || trimmed.length < 2) {
      setData(null);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/ara/oneri?q=${encodeURIComponent(trimmed)}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? (r.json() as Promise<SearchSuggestion>) : null))
        .then((d) => {
          if (d) {
            setData(d);
            setActive(-1);
          }
        })
        .catch(() => {});
    }, 160);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, expanded]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const rows = useMemo<Row[]>(() => {
    if (!data) return [];
    return [
      ...data.series.map((s) => ({
        key: `s-${s.slug}`,
        href: `/seri/${s.slug}`,
        label: s.title,
        sub: `Seri · ${s.publisher} · ${s.volumes} cilt`,
        price: s.minPrice !== null ? `${formatPrice(s.minPrice)} ve üstü` : undefined,
      })),
      ...data.volumes.map((v) => ({
        key: `v-${v.slug}`,
        href: `/manga/${v.slug}`,
        label: volumeName(v.title, v.number, v.label),
        sub: v.store ? `Cilt · ${v.store}` : "Cilt · Stokta yok",
        price: v.price !== null ? formatPrice(v.price) : undefined,
      })),
      ...data.publishers.map((p) => ({
        key: `p-${p.slug}`,
        href: `/yayinevi/${p.slug}`,
        label: p.name,
        sub: `Yayınevi · ${p.series} seri`,
      })),
    ];
  }, [data]);

  const showList = expanded && rows.length > 0;

  return (
    <div ref={wrapRef} className="relative flex items-center">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-label={expanded ? "Aramayı kapat" : "Arama aç"}
        aria-expanded={expanded}
        className="mag-theme-btn"
      >
        <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <span className="hidden lg:inline">Ara</span>
      </button>

      {expanded && (
        <div className="mag-panel-hard absolute top-full right-0 z-50 mt-2 w-80 p-2.5 text-ink sm:w-96">
          <form
            action="/ara"
            role="search"
            onSubmit={(e) => {
              // Panel kapanınca form DOM'dan kalkar ve tarayıcı kendi gönderimini iptal eder; yönlendirmeyi biz yaparız.
              e.preventDefault();
              const term = q.trim();
              setExpanded(false);
              router.push(term ? `/ara?q=${encodeURIComponent(term)}` : "/ara");
            }}
            className="mag-sf flex w-full items-center"
          >
            <input
              ref={inputRef}
              name="q"
              type="search"
              value={q}
              maxLength={100}
              autoComplete="off"
              aria-label="Manga ara"
              placeholder="Seri, cilt, yazar veya ISBN"
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (!showList) return;
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((a) => (a + 1) % rows.length);
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => (a <= 0 ? rows.length - 1 : a - 1));
                } else if (e.key === "Enter" && active >= 0 && rows[active]) {
                  e.preventDefault();
                  setExpanded(false);
                  router.push(rows[active].href);
                }
              }}
              style={{ height: 42, fontSize: 15, padding: "0 12px" }}
            />
            <button type="submit" style={{ padding: "0 16px", fontSize: 14 }}>
              Ara
            </button>
          </form>

          {showList && (
            <ul
              role="listbox"
              className="mt-2 max-h-80 divide-y divide-line overflow-y-auto border-t border-[var(--glass-border)] pt-1"
            >
              {rows.map((r, i) => (
                <li key={r.key} role="option" aria-selected={i === active}>
                  <Link
                    href={r.href}
                    onClick={() => setExpanded(false)}
                    className={`flex min-h-11 items-baseline justify-between gap-3 px-2.5 py-2 text-sm transition-colors ${
                      i === active ? "bg-accent text-on-accent font-bold" : "hover:bg-black/8 dark:hover:bg-white/10"
                    }`}
                  >
                    <span className="min-w-0 truncate">
                      <span className="block truncate font-bold">{r.label}</span>
                      <span className={`block truncate text-xs ${i === active ? "opacity-85" : "text-muted"}`}>{r.sub}</span>
                    </span>
                    {r.price && (
                      <span className={`shrink-0 font-display text-xs ${i === active ? "text-on-accent" : "text-price"}`}>
                        {r.price}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
