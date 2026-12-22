"use client";
import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { CatalogShelf } from "@/lib/shelf";
import { fold, formatPrice } from "@/lib/text";
import { Cover } from "./Cover";
import { PageBand, PageHero, type Crumb } from "./PageBand";

type SortBy = "az" | "cilt" | "ucuz";

/** İlk çizimde ve her "daha fazla" adımında gösterilen seri sayısı (mobilde 740 kapağı birden çizmemek için). */
const STEP = 48;

/** Tüm manga serileri kataloğu: sarı dergi başlık bandı, tür sekmeleri ve keskin dergi kapak ızgarası. */
export function SeriesCatalog({
  shelves,
  title = "Tüm manga serileri",
  intro,
  crumbs,
  children,
}: {
  shelves: CatalogShelf[];
  title?: string;
  intro?: string;
  crumbs?: Crumb[];
  children?: React.ReactNode;
}) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("");
  const [sort, setSort] = useState<SortBy>("cilt");
  const dq = useDeferredValue(q);
  const [limit, setLimit] = useState(STEP);
  const more = useRef<HTMLDivElement>(null);

  const allItems = useMemo(
    // Bir seri birden çok türde olabilir; türü bilinmeyen seri bulunduğu rafın adıyla süzülür.
    () => shelves.flatMap((s) => s.items.map((item) => ({ ...item, genres: item.genres?.length ? item.genres : [s.name] }))),
    [shelves],
  );
  const genres = useMemo(() => {
    const n = new Map<string, number>();
    for (const i of allItems) for (const g of i.genres) n.set(g, (n.get(g) ?? 0) + 1);
    return [...n].sort((a, b) => Number(a[0] === "Diğer") - Number(b[0] === "Diğer") || b[1] - a[1] || a[0].localeCompare(b[0], "tr"));
  }, [allItems]);

  const filtered = useMemo(() => {
    const words = fold(dq).split(" ").filter(Boolean);
    const list = allItems.filter((i) => (!cat || i.genres.includes(cat)) && (!words.length || words.every((w) => i.find.includes(w))));
    if (sort === "az") return [...list].sort((a, b) => a.title.localeCompare(b.title, "tr"));
    if (sort === "ucuz") return [...list].sort((a, b) => (a.minPrice ?? 1e12) - (b.minPrice ?? 1e12));
    return [...list].sort((a, b) => b.volumes - a.volumes || a.title.localeCompare(b.title, "tr"));
  }, [allItems, cat, dq, sort]);

  // Filtre/sıralama değişince listeyi başa sar.
  useEffect(() => setLimit(STEP), [cat, dq, sort]);

  // Liste sonuna yaklaşınca sıradaki grubu otomatik yükle (buton da erişilebilir yedek olarak kalır).
  const hasMore = filtered.length > limit;
  useEffect(() => {
    const el = more.current;
    if (!el || !hasMore || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((e) => { if (e[0]?.isIntersecting) setLimit((n) => n + STEP); }, { rootMargin: "800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, limit]);

  return (
    <>
      <PageHero
        tone="yl"
        crumbs={crumbs ?? [{ label: "Ana sayfa", href: "/" }, { label: "Seriler" }]}
        title={title}
        subtitle={intro ?? `${allItems.length} Türkçe manga serisi. Birini seç, her cildinin en ucuz fiyatını gör.`}
        actions={
          <div className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:items-center">
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Seri veya yazar filtrele"
              placeholder="Seri veya yazar filtrele…"
              className="mag-input w-full sm:w-64"
            />
            <select
              aria-label="Sıralama"
              value={sort}
              onChange={(e) => setSort(e.target.value as SortBy)}
              className="mag-select w-full cursor-pointer sm:w-auto"
            >
              <option value="cilt">Cilt sayısına göre</option>
              <option value="az">A–Z</option>
              <option value="ucuz">Başlangıç fiyatına göre</option>
            </select>
          </div>
        }
      >
        {children}
        {genres.length > 1 && (
          <nav aria-label="Türe göre süz" className="mag-tabs pt-1">
            <button type="button" aria-pressed={cat === ""} onClick={() => setCat("")} className={`tab ${cat === "" ? "tab-on" : ""}`}>
              Hepsi ({allItems.length})
            </button>
            {genres.map(([name, n]) => (
              <button key={name} type="button" aria-pressed={cat === name} onClick={() => setCat(name)} className={`tab ${cat === name ? "tab-on" : ""}`}>
                {name} ({n})
              </button>
            ))}
          </nav>
        )}
      </PageHero>

      <PageBand tone="wh">
        {!filtered.length ? (
          <div className="mag-panel p-8 text-center">
            <p className="text-sm text-muted">Bu filtreye uyan seri bulunamadı.</p>
            <button
              type="button"
              onClick={() => { setQ(""); setCat(""); }}
              className="btn-primary mt-4 text-sm"
            >
              Filtreyi sıfırla
            </button>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {filtered.slice(0, limit).map((s) => (
              <li key={s.id}>
                <Link href={`/seri/${s.slug}`} prefetch={false} className="mag-it group h-full">
                  <div className="mag-cv">
                    <Cover
                      title={s.name}
                      url={s.coverUrl}
                      fillContainer
                      sizes="(max-width: 640px) 46vw, 190px"
                      small
                      out={s.minPrice === null}
                      hideOut
                    />
                  </div>
                  <h3 className="line-clamp-2">{s.name}</h3>
                  <span className="mag-sm truncate">{s.publisher}, {s.volumes} cilt</span>
                  {s.minPrice !== null ? (
                    <span className="mag-pr text-[1.28rem]">
                      {formatPrice(s.minPrice)} <small className="mag-sm font-sans">ve üstü</small>
                    </span>
                  ) : (
                    <span className="mag-sm mt-auto pt-2 font-bold">Stokta yok</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {hasMore && (
          <div ref={more} className="mt-8 flex flex-col items-center gap-2">
            <button type="button" onClick={() => setLimit((n) => n + STEP)} className="btn-primary min-h-11 px-6 text-sm">
              Daha fazla seri göster
            </button>
            <span className="text-xs text-muted">{Math.min(limit, filtered.length)} / {filtered.length} seri</span>
          </div>
        )}
      </PageBand>
    </>
  );
}
