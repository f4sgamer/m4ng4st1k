"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { SearchSuggestion } from "@/db/queries";
import { formatPrice, volumeName } from "@/lib/text";

type Row = { key: string; href: string; label: string; sub: string; price?: string };

export function SearchForm({
  defaultValue,
  sort,
  big,
  variant = "default",
}: {
  defaultValue?: string;
  sort?: string;
  big?: boolean;
  variant?: "default" | "cover";
}) {
  const router = useRouter();
  const [q, setQ] = useState(defaultValue ?? "");
  const [data, setData] = useState<SearchSuggestion | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setQ(defaultValue ?? ""); }, [defaultValue]);

  useEffect(() => {
    const trimmed = q.trim();
    if (trimmed.length < 2) { setData(null); return; }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/ara/oneri?q=${encodeURIComponent(trimmed)}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? (r.json() as Promise<SearchSuggestion>) : null))
        .then((d) => { if (d) { setData(d); setActive(-1); } })
        .catch(() => {});
    }, 170);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const rows = useMemo<Row[]>(() => {
    if (!data) return [];
    return [
      ...data.series.map((s) => ({
        key: `s-${s.slug}`, href: `/seri/${s.slug}`, label: s.title,
        sub: `Seri · ${s.publisher} · ${s.volumes} cilt`,
        price: s.minPrice !== null ? `${formatPrice(s.minPrice)}~` : undefined,
      })),
      ...data.volumes.map((v) => ({
        key: `v-${v.slug}`, href: `/manga/${v.slug}`, label: volumeName(v.title, v.number, v.label),
        sub: v.store ? `Cilt · ${v.store}` : "Cilt · Stokta yok",
        price: v.price !== null ? formatPrice(v.price) : undefined,
      })),
      ...data.publishers.map((p) => ({
        key: `p-${p.slug}`, href: `/yayinevi/${p.slug}`, label: p.name,
        sub: `Yayınevi · ${p.series} seri`,
      })),
    ];
  }, [data]);

  const showList = open && rows.length > 0;
  const isCover = variant === "cover";

  return (
    <div ref={boxRef} className="relative w-full">
      <form
        action="/ara"
        role="search"
        className={isCover ? "mag-sf" : "glass-pill flex w-full items-center p-1"}
        onSubmit={() => setOpen(false)}
      >
        <input
          name="q"
          type="search"
          value={q}
          maxLength={100}
          autoComplete="off"
          aria-label="Manga ara"
          aria-expanded={showList}
          aria-autocomplete="list"
          placeholder={isCover ? "Seri, cilt, yazar veya ISBN" : "Seri, cilt, yazar veya ISBN ara…"}
          onFocus={() => setOpen(true)}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onKeyDown={(e) => {
            if (!showList) return;
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % rows.length); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a <= 0 ? rows.length - 1 : a - 1)); }
            else if (e.key === "Escape") { setOpen(false); setActive(-1); }
            else if (e.key === "Enter" && active >= 0 && rows[active]) {
              e.preventDefault();
              setOpen(false);
              router.push(rows[active].href);
            }
          }}
          className={
            isCover
              ? undefined
              : `min-w-0 flex-1 bg-transparent px-3.5 text-ink placeholder:text-muted focus:outline-none ${big ? "py-2.5 text-base" : "py-1.5 text-sm"}`
          }
        />
        {sort && <input type="hidden" name="sirala" value={sort} />}
        <button type="submit" className={isCover ? undefined : "btn-primary shrink-0 px-4 py-1.5 text-sm"}>
          Ara
        </button>
      </form>
      {showList && (
        <ul
          role="listbox"
          className="glass-strong absolute inset-x-0 top-full z-50 mt-1.5 max-h-96 overflow-y-auto p-1 text-ink shadow-xl"
        >
          {rows.map((r, i) => (
            <li key={r.key} role="option" aria-selected={i === active}>
              <Link
                href={r.href}
                onClick={() => setOpen(false)}
                className={`flex items-baseline justify-between gap-3 px-3 py-2 text-sm transition-colors ${
                  i === active
                    ? "bg-accent text-on-accent font-bold"
                    : "hover:bg-black/8 dark:hover:bg-white/10"
                }`}
              >
                <span className="min-w-0 truncate">
                  <span className="block truncate font-bold">{r.label}</span>
                  <span className={`block truncate text-xs ${i === active ? "opacity-85" : "text-muted"}`}>{r.sub}</span>
                </span>
                {r.price && (
                  <span className={`shrink-0 font-display text-sm ${i === active ? "text-on-accent" : "text-price"}`}>
                    {r.price}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
