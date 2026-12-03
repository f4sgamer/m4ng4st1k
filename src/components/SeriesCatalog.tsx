"use client";
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import type { Shelf } from "@/lib/shelf";
import { fold, formatPrice } from "@/lib/text";
import { Cover } from "./Cover";

type SortBy = "az" | "cilt" | "ucuz";

/** Tüm manga serileri kataloğu: raf/tür sekmeleri + modern Liquid Glass kart ızgarası. */
export function SeriesCatalog({ shelves, title = "Tüm manga serileri", intro, children }: { shelves: Shelf[]; title?: string; intro?: string; children?: React.ReactNode }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("");
  const [sort, setSort] = useState<SortBy>("cilt");
  const dq = useDeferredValue(q);

  const allItems = useMemo(() => shelves.flatMap((s) => s.items.map((item) => ({ ...item, shelfId: s.id, shelfName: s.name }))), [shelves]);

  const filtered = useMemo(() => {
    const words = fold(dq).split(" ").filter(Boolean);
    const list = allItems.filter((i) => (!cat || i.shelfId === cat) && (!words.length || words.every((w) => i.find.includes(w))));
    if (sort === "az") return [...list].sort((a, b) => a.title.localeCompare(b.title, "tr"));
    if (sort === "ucuz") return [...list].sort((a, b) => (a.minPrice ?? 1e12) - (b.minPrice ?? 1e12));
    return [...list].sort((a, b) => b.volumes - a.volumes || a.title.localeCompare(b.title, "tr"));
  }, [allItems, cat, dq, sort]);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          {children}
          <h1 className="page-title">{title}</h1>
          <p className="mt-1 text-sm text-muted">{intro ?? `${allItems.length} Türkçe manga serisi`}</p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <input
            type="search" value={q} onChange={(e) => setQ(e.target.value)}
            aria-label="Seri veya yazar filtrele" placeholder="Seri veya yazar filtrele…"
            className="line-input flex-1 sm:w-64"
          />
          <select aria-label="Sıralama" value={sort} onChange={(e) => setSort(e.target.value as SortBy)} className="line-input cursor-pointer">
            <option value="cilt">Cilt sayısına göre</option>
            <option value="az">A–Z</option>
            <option value="ucuz">Başlangıç fiyatına göre</option>
          </select>
        </div>
      </div>

      {shelves.length > 1 && (
        <nav aria-label="Kategoriler" className="mb-6 flex gap-1.5 overflow-x-auto pb-1">
          <button type="button" onClick={() => setCat("")} className={`tab ${cat === "" ? "tab-on" : ""}`}>Hepsi ({allItems.length})</button>
          {shelves.map((s) => (
            <button key={s.id} type="button" onClick={() => setCat(s.id)} className={`tab ${cat === s.id ? "tab-on" : ""}`}>
              {s.name} ({s.items.length})
            </button>
          ))}
        </nav>
      )}

      {!filtered.length ? (
        <div className="glass p-8 text-center text-muted">
          Bu filtreye uyan seri bulunamadı.{" "}
          <button type="button" onClick={() => { setQ(""); setCat(""); }} className="cursor-pointer font-semibold text-accent2 underline">Filtreyi sıfırla</button>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {filtered.map((s) => (
            <li key={s.id}>
              <Link href={`/seri/${s.slug}`} prefetch={false} className="glass-card group flex h-full flex-col p-2.5">
                <div className="overflow-hidden rounded-xl">
                  <Cover title={s.name} url={s.coverUrl} sizes="(max-width: 640px) 45vw, 180px" small out={s.minPrice === null} />
                </div>
                <div className="flex flex-1 flex-col px-1 pt-2.5">
                  <p className="line-clamp-2 text-[0.94rem] leading-snug font-semibold group-hover:text-accent2">{s.name}</p>
                  <p className="mt-0.5 truncate text-xs text-muted">{s.publisher} · {s.volumes} cilt</p>
                  <p className="mt-auto pt-2 font-mono text-sm font-bold text-price">
                    {s.minPrice !== null ? `${formatPrice(s.minPrice)}~` : "Stokta yok"}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
