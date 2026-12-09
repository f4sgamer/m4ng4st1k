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

/** Tüm manga serileri kataloğu: sarı dergi başlık bandı, raf/tür sekmeleri ve keskin dergi kapak ızgarası. */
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
    () => shelves.flatMap((s) => s.items.map((item) => ({ ...item, shelfId: s.id, shelfName: s.name }))),
    [shelves],
  );

  const filtered = useMemo(() => {
    const words = fold(dq).split(" ").filter(Boolean);
    const list = allItems.filter((i) => (!cat || i.shelfId === cat) && (!words.length || words.every((w) => i.find.includes(w))));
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
        subtitle={intro ?? `${allItems.length} Türkçe manga serisi · Her cildin en ucuz fiyatını karşılaştır`}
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
        {shelves.length > 1 && (
          <nav aria-label="Kategoriler" className="mag-tabs pt-1">
            <button type="button" onClick={() => setCat("")} className={`tab ${cat === "" ? "tab-on" : ""}`}>
              Hepsi ({allItems.length})
            </button>
            {shelves.map((s) => (
              <button key={s.id} type="button" onClick={() => setCat(s.id)} className={`tab ${cat === s.id ? "tab-on" : ""}`}>
                {s.name} ({s.items.length})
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
                    />
                  </div>
                  <h3 className="line-clamp-2">{s.name}</h3>
                  <span className="mag-sm truncate">{s.publisher} · {s.volumes} cilt</span>
                  <span className="mag-pr text-[1.28rem]">
                    {s.minPrice !== null ? `${formatPrice(s.minPrice)}~` : "Stokta yok"}
                  </span>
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
