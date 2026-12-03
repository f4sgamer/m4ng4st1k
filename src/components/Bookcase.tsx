"use client";
import Link from "next/link";
import { memo, useCallback, useDeferredValue, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { spineSize, spineStyle, toneFor, type Shelf, type ShelfItem } from "@/lib/shelf";
import { fold, formatPrice } from "@/lib/text";
import { calm, useStage } from "./BookStage";
import { Cover } from "./Cover";

type Pop = { s: ShelfItem; x: number; y: number; below: boolean };
type SetPop = (p: Pop | null) => void;

const WIDE = "(min-width: 1024px)";
const subscribe = (f: () => void) => { const m = matchMedia(WIDE); m.addEventListener("change", f); return () => m.removeEventListener("change", f); };

/** Raflar fareyle gezerken yeniden çizilmesin diye bilgi kartından ayrı tutulur. */
const Shelves = memo(function Shelves({ view, setPop }: { view: Shelf[]; setPop: SetPop }) {
  const { openBook } = useStage();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const items = useMemo(() => new Map(view.flatMap((s) => s.items.map((i) => [i.id, i] as const))), [view]);
  const spineOf = (t: EventTarget) => (t as HTMLElement).closest<HTMLAnchorElement>("a.spine");
  const itemOf = (el: HTMLElement) => items.get(Number(el.dataset.id));

  const hide = () => { clearTimeout(timer.current); setPop(null); };
  const show = (e: React.SyntheticEvent) => {
    const el = spineOf(e.target);
    clearTimeout(timer.current);
    if (!el) { setPop(null); return; }
    timer.current = setTimeout(() => {
      const s = itemOf(el);
      if (!s) return;
      const r = el.getBoundingClientRect();
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), half = 12 * rem;
      const below = r.top < 16 * rem;
      setPop({ s, x: Math.min(Math.max(r.x + r.width / 2, half), innerWidth - half), y: below ? r.bottom + 8 : r.top - 8, below });
    }, 70);
  };
  const pick = (e: React.MouseEvent) => {
    const el = spineOf(e.target);
    const s = el && itemOf(el);
    if (!el || !s || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    hide();
    const r = el.getBoundingClientRect();
    if (!calm()) {
      setTimeout(() => { el.style.opacity = "0"; }, 50);
      setTimeout(() => { el.style.opacity = ""; }, 9000);
    }
    openBook({ href: `/manga/${s.first}`, title: s.name, tone: spineStyle(s).back, cover: s.coverUrl, rect: { x: r.x, y: r.y, w: r.width, h: r.height } });
  };

  return (
    <div className="bookcase" onMouseOver={show} onMouseLeave={hide} onFocus={(e) => spineOf(e.target)?.matches(":focus-visible") && show(e)} onBlur={hide} onClickCapture={pick}>
      {view.map((shelf) => (
        <section key={shelf.id} aria-labelledby={`raf-${shelf.id}`} className="shelf-sec">
          <h2 id={`raf-${shelf.id}`} className="shelf-head"><span className="label">{shelf.name}</span></h2>
          <ul className="shelf-rows">
            {shelf.items.map((s) => {
              const { w, h } = spineSize(s), st = spineStyle(s);
              return (
                <li key={s.id}>
                  <Link href={`/manga/${s.first}`} prefetch={false} data-id={s.id} className={`spine spine-${st.kind}`} aria-label={`${s.title}, ${s.volumes} cilt`}
                    style={{ width: `${w / 16}rem`, height: `${h / 16}rem`, "--tone": st.back, "--ink2": st.ink } as React.CSSProperties}>
                    <span className="spine-title">{s.name}</span>
                    <span className="spine-n">{s.volumes}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
});

const Covers = memo(function Covers({ view }: { view: Shelf[] }) {
  return (
    <div className="space-y-9">
      {view.map((shelf) => (
        <section key={shelf.id} className="lazy-shelf" aria-labelledby={`m-${shelf.id}`}>
          <h2 id={`m-${shelf.id}`} className="mb-3 border-b border-line pb-1.5 font-display text-xl font-medium">{shelf.name} <span className="font-sans text-sm font-normal text-muted">{shelf.items.length}</span></h2>
          <ul className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-6">
            {shelf.items.map((s) => (
              <li key={s.id}>
                <Link href={`/seri/${s.slug}`} prefetch={false} className="block">
                  <div className="overflow-hidden"><Cover title={s.name} url={s.coverUrl} sizes="33vw" small out={s.minPrice === null} /></div>
                  <p className="mt-2 line-clamp-2 text-sm leading-tight font-semibold">{s.name}</p>
                  <p className="text-xs text-muted">{s.volumes} cilt</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
});

type Props = { shelves: Shelf[]; mobile: boolean; title?: string; intro?: string; children?: React.ReactNode };

/** Yalnızca ekrana uyan görünüm çizilir: telefonda yüzlerce görünmeyen sırt yüklenmez. */
export function Bookcase({ shelves, mobile, title = "Kitaplık", intro, children }: Props) {
  const wide = useSyncExternalStore(subscribe, () => matchMedia(WIDE).matches, () => !mobile);
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<string | null>(null);
  const [pop, setPop] = useState<Pop | null>(null);
  const show = useCallback<SetPop>((p) => setPop(p), []);
  const dq = useDeferredValue(q);
  const total = useMemo(() => shelves.reduce((n, s) => n + s.items.length, 0), [shelves]);
  const view = useMemo(() => {
    const words = fold(dq).split(" ").filter(Boolean);
    return shelves.map((s) => ({ ...s, items: words.length ? s.items.filter((i) => words.every((w) => i.find.includes(w))) : s.items }))
      .filter((s) => s.items.length && (!only || s.id === only));
  }, [shelves, dq, only]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          {children}
          <h1 className="page-title">{title}</h1>
          <p className="mt-1 text-muted">{intro ?? `${total} seri`}</p>
        </div>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rafta seri ara" placeholder="Rafta ara: seri ya da yazar" className="line-input w-full sm:w-72" />
      </div>
      {shelves.length > 1 && (
        <nav aria-label="Raflar" className="-mx-4 mb-6 flex gap-x-5 overflow-x-auto border-b border-line px-4 lg:mx-0 lg:flex-wrap lg:px-0">
          {[{ id: "", name: "Hepsi" }, ...shelves].map((s) => {
            const on = (only ?? "") === s.id;
            return <button key={s.id} type="button" aria-pressed={on} onClick={() => setOnly(s.id || null)} className={`tab shrink-0 ${on ? "tab-on" : ""}`}>{s.name}</button>;
          })}
        </nav>
      )}
      {!view.length && <p className="py-10 text-muted">Rafta böyle bir seri yok. <button type="button" onClick={() => { setQ(""); setOnly(null); }} className="cursor-pointer text-accent underline">Bütün rafları göster</button></p>}
      {view.length > 0 && (wide ? <Shelves view={view} setPop={show} /> : <Covers view={view} />)}

      {pop && (
        <div role="tooltip" className="shelf-pop" style={{ left: pop.x, top: pop.y, transform: `translate(-50%, ${pop.below ? "0" : "-100%"})` }}>
          <div className="w-28 shrink-0 self-start"><Cover key={pop.s.id} title={pop.s.name} url={pop.s.coverUrl} sizes="112px" eager small out={pop.s.minPrice === null} /></div>
          <div className="min-w-0">
            <p className="pop-title">{pop.s.title}</p>
            <p className="pop-line">{pop.s.author ?? pop.s.publisher}</p>
            <p className="pop-line">{pop.s.volumes === 1 ? "Tek cilt" : `${pop.s.volumes} cilt`}{pop.s.completed && ", tamamlandı"}</p>
            <p className="pop-sum">{pop.s.summary}</p>
            {pop.s.minPrice !== null && <p className="pop-price">{formatPrice(pop.s.minPrice)}<span> ve üzeri</span></p>}
          </div>
        </div>
      )}
    </div>
  );
}
