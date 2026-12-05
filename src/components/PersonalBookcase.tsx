"use client";
import { useCallback, useDeferredValue, useMemo, useRef, useState } from "react";
import { spineSize, spineStyle, type PersonalShelf, type PersonalShelfItem } from "@/lib/shelf";
import { fold } from "@/lib/text";
import { Cover } from "./Cover";
import { PersonalNotebook, type NotebookBook } from "./PersonalNotebook";

type Pop = { s: PersonalShelfItem; x: number; y: number; below: boolean };

/**
 * Kullanıcının özel yan-sırtlı kitaplığı (/kitapligim ve herkese açık /raf/[handle]).
 * Kitapların yan sırt görselleri ahşap raflarda dizilir; bir kitaba tıklandığında satış sayfası değil
 * o kitabın özel not defteri (PersonalNotebook) açılır.
 */
export function PersonalBookcase({
  shelves,
  title = "Özel Kitaplığım",
  intro,
  readOnly = false,
  publicHandle,
}: {
  shelves: PersonalShelf[];
  title?: string;
  intro?: string;
  readOnly?: boolean;
  publicHandle?: string;
}) {
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<string | null>(null);
  const [pop, setPop] = useState<Pop | null>(null);
  const [activeBook, setActiveBook] = useState<NotebookBook | null>(null);
  const [noteState, setNoteState] = useState<Record<number, { hasNote: boolean; rating: number | null }>>({});
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dq = useDeferredValue(q);

  const total = useMemo(() => shelves.reduce((n, s) => n + s.items.length, 0), [shelves]);
  const view = useMemo(() => {
    const words = fold(dq).split(" ").filter(Boolean);
    return shelves
      .map((s) => ({
        ...s,
        items: words.length ? s.items.filter((i) => words.every((w) => i.find.includes(w))) : s.items,
      }))
      .filter((s) => s.items.length && (!only || s.id === only));
  }, [shelves, dq, only]);

  const itemMap = useMemo(
    () => new Map(view.flatMap((s) => s.items.map((i) => [i.id, i] as const))),
    [view],
  );

  const hidePop = () => {
    clearTimeout(timer.current);
    setPop(null);
  };

  const showPop = (e: React.SyntheticEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLButtonElement>("button.spine");
    clearTimeout(timer.current);
    if (!el) {
      setPop(null);
      return;
    }
    timer.current = setTimeout(() => {
      const s = itemMap.get(Number(el.dataset.id));
      if (!s) return;
      const r = el.getBoundingClientRect();
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const half = 11.5 * rem;
      const below = r.top < 15 * rem;
      setPop({
        s,
        x: Math.min(Math.max(r.x + r.width / 2, half), innerWidth - half),
        y: below ? r.bottom + 8 : r.top - 8,
        below,
      });
    }, 80);
  };

  const openNotebook = useCallback((s: PersonalShelfItem) => {
    hidePop();
    setActiveBook({
      id: s.id,
      slug: s.slug,
      title: s.title,
      name: s.name,
      author: s.author,
      publisher: s.publisher,
      volumes: s.volumes,
      coverUrl: s.coverUrl,
    });
  }, []);

  const handleSaved = useCallback((seriesId: number, hasNote: boolean, rating: number | null) => {
    setNoteState((prev) => ({ ...prev, [seriesId]: { hasNote, rating } }));
  }, []);

  const metaOf = (s: PersonalShelfItem) => ({
    hasNote: noteState[s.id]?.hasNote ?? Boolean(s.hasNote),
    rating: noteState[s.id] !== undefined ? noteState[s.id].rating : (s.rating ?? null),
  });

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="mag-section-h2">{title}</h2>
          <p className="mt-1 text-sm text-muted">
            {intro ?? `${total} seri · Bir kitabın sırtına tıklayarak özel not defterini açabilirsin`}
          </p>
        </div>
        {total > 0 && (
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Kitaplığımda ara"
            placeholder="Kitaplığımda ara…"
            className="mag-input w-full sm:w-64"
          />
        )}
      </div>

      {shelves.length > 1 && (
        <nav aria-label="Raflarım" className="mag-tabs mb-5 md:flex-wrap">
          {[{ id: "", name: "Hepsi" }, ...shelves].map((s) => {
            const on = (only ?? "") === s.id;
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={on}
                onClick={() => setOnly(s.id || null)}
                className={`tab text-xs sm:text-sm ${on ? "tab-on" : ""}`}
              >
                {s.name}
              </button>
            );
          })}
        </nav>
      )}

      {!view.length ? (
        <div className="mag-panel p-8 text-center text-sm text-muted">
          {total === 0
            ? "Rafında henüz hiç manga yok. Seriler sayfasından sahip olduğun ciltleri işaretlediğinde burada yan sırtlarıyla dizilir."
            : "Aramana uyan seri rafta bulunamadı."}
        </div>
      ) : (
        <div
          className="bookcase"
          onMouseOver={showPop}
          onMouseLeave={hidePop}
          onFocus={(e) => (e.target as HTMLElement).closest("button.spine")?.matches(":focus-visible") && showPop(e)}
          onBlur={hidePop}
        >
          {view.map((shelf) => (
            <section key={shelf.id} aria-labelledby={`praf-${shelf.id}`} className="shelf-sec">
              <h3 id={`praf-${shelf.id}`} className="shelf-head">
                <span className="label">{shelf.name}</span>
              </h3>
              <ul className="shelf-rows">
                {shelf.items.map((s) => {
                  const { w, h } = spineSize(s);
                  const st = spineStyle(s);
                  const m = metaOf(s);
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        data-id={s.id}
                        onClick={() => openNotebook(s)}
                        className={`spine spine-${st.kind}`}
                        aria-label={`${s.title}, ${s.volumes} cilt. Özel not defterini aç`}
                        style={
                          {
                            width: `${w / 16}rem`,
                            height: `${h / 16}rem`,
                            "--tone": st.back,
                            "--ink2": st.ink,
                          } as React.CSSProperties
                        }
                      >
                        {m.hasNote && <span className="spine-dot" title="Kişisel not var" />}
                        <span className="spine-title">{s.name}</span>
                        <span className="spine-n">{s.volumes}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {/* Masaüstünde sırta gelince çıkan önizleme kartı */}
      {pop && (
        <div
          role="tooltip"
          className="shelf-pop hidden lg:flex"
          style={{ left: pop.x, top: pop.y, transform: `translate(-50%, ${pop.below ? "0" : "-100%"})` }}
        >
          <div className="mag-cv w-20 shrink-0 self-start !border-2">
            <Cover key={pop.s.id} title={pop.s.name} url={pop.s.coverUrl} fillContainer sizes="80px" eager small />
          </div>
          <div className="min-w-0">
            <p className="pop-title">{pop.s.title}</p>
            <p className="pop-line">{pop.s.author ?? pop.s.publisher}</p>
            <p className="pop-line">
              {pop.s.volumes} cilt rafında
              {metaOf(pop.s).rating ? ` · ★ ${metaOf(pop.s).rating}/5` : ""}
            </p>
            <p className="mt-1.5 text-xs font-extrabold text-accent2">
              {readOnly ? "Not defterini incelemek için tıkla →" : "Özel not defterini açmak için tıkla →"}
            </p>
          </div>
        </div>
      )}

      {/* Tıklanan kitabın özel not defteri */}
      {activeBook && (
        <PersonalNotebook
          book={activeBook}
          readOnly={readOnly}
          publicHandle={publicHandle}
          onClose={() => setActiveBook(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}
