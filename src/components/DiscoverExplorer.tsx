"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  applyFilters, askFromFilters, BUDGETS, filterCount, filterQuery, genreOptions, isBrowsing, LENGTHS, NO_FILTER, PAGE, parseFilters, SORTS, STATUSES,
  type DiscoverFilters, type DiscoverSeries, type GenreOption, type GenreTile, type Rail, type SpotlightSeries,
} from "@/lib/discover";
import type { PublicAiStatus } from "@/lib/ai-config";
import type { AssistantScope } from "@/lib/assistant";
import { formatPrice } from "@/lib/text";
import { Cover } from "./Cover";
import { MangaAssistant, MOOD_CARDS } from "./MangaAssistant";

type Patch = (p: Partial<DiscoverFilters>) => void;
type Panel = "tur" | "butce" | "uzunluk" | "durum";

const tl = (n: number) => `${n.toLocaleString("tr-TR")} TL`;

const Icon = ({ d, className = "size-4" }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);
const D = {
  search: "M20 20l-4.2-4.2M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0z",
  tune: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5",
  down: "M6 9l6 6 6-6",
  x: "M6 6l12 12M18 6L6 18",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  shuffle: "M16 4h4v4M20 4l-6.5 6.5M4 20l5.5-5.5M16 20h4v-4M20 20L4 4",
};

function SeriesCard({ s, eager }: { s: DiscoverSeries; eager?: boolean }) {
  return (
    <Link href={`/seri/${s.slug}`} prefetch={false} className="mag-it h-full">
      <div className="mag-cv">
        <Cover title={s.title} url={s.coverUrl} fillContainer small eager={eager} sizes="(max-width: 640px) 46vw, 200px" />
      </div>
      <h3 className="line-clamp-2">{s.title}</h3>
      <span className="mag-sm truncate">
        {s.volumes === 1 ? "Tek cilt" : `${s.volumes} cilt`}, {s.completed ? "tamamlandı" : "sürüyor"}
      </span>
      <span className="mag-pr">{formatPrice(s.totalCost)}</span>
      <span className="mag-sm text-xs">
        {s.inStockCount < s.volumes ? `Stoktaki ${s.inStockCount} cildin toplamı` : s.volumes > 1 ? `Cilt başı ${formatPrice(s.avgPrice)}` : s.publisher}
      </span>
    </Link>
  );
}

/** Ne okuyacağını bilmeyene tek öneri: dergi panelleri; yandaki dar paneller sıradaki önerilerdir. */
function Spotlight({ pool }: { pool: SpotlightSeries[] }) {
  const [at, setAt] = useState(0);
  if (pool.length < 3) return null;
  const s = pool[at];
  const next = [pool[(at + 1) % pool.length], pool[(at + 2) % pool.length]];
  const shuffle = () => setAt((i) => (i + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length);
  return (
    <section className="kf-spot" aria-label="Öne çıkan seri">
      <div className="kf-spot-tx" aria-live="polite">
        <p className="kf-spot-g">{s.genres.slice(0, 3).join(", ")}</p>
        <h2>{s.title}</h2>
        <p className="kf-spot-d">{s.description}</p>
        <p className="kf-spot-p">
          <b>{formatPrice(s.totalCost)}</b>
          <span>{s.volumes === 1 ? "Tek cilt" : `${s.volumes} cildin tamamı`}{s.completed ? ", seri tamamlandı" : ", seri sürüyor"}</span>
        </p>
        <div className="kf-spot-a">
          <Link href={`/seri/${s.slug}`} className="mag-go">Fiyatları gör</Link>
          <button type="button" onClick={shuffle} className="kf-ghost"><Icon d={D.shuffle} />Başka öner</button>
        </div>
      </div>
      <div className="kf-panels">
        <Link key={s.id} href={`/seri/${s.slug}`} className="kf-pn kf-pn-main" tabIndex={-1} aria-hidden>
          <Cover title={s.title} url={s.coverUrl} fillContainer eager sizes="420px" />
        </Link>
        {next.map((n, i) => (
          <button key={n.id} type="button" className="kf-pn" onClick={() => setAt((at + i + 1) % pool.length)} aria-label={`${n.title} serisini göster`}>
            <Cover title={n.title} url={n.coverUrl} fillContainer eager sizes="220px" />
          </button>
        ))}
      </div>
    </section>
  );
}

/** Yatay raf: telefonda parmakla, masaüstünde oklarla kayar. */
function Scroller({ label, className, children }: { label: string; className: string; children: React.ReactNode }) {
  const ref = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const measure = () => {
    const el = ref.current;
    if (!el) return;
    const start = el.scrollLeft < 8, end = el.scrollLeft + el.clientWidth > el.scrollWidth - 8;
    setEdge((e) => (e.start === start && e.end === end ? e : { start, end }));
  };
  useEffect(measure, []);
  const go = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: "smooth" });
  return (
    <div className="kf-scroll">
      <button type="button" className="kf-arrow kf-arrow-l" disabled={edge.start} onClick={() => go(-1)} aria-label={`${label}: geri kaydır`}><Icon d={D.left} /></button>
      <ul ref={ref} onScroll={measure} className={className}>{children}</ul>
      <button type="button" className="kf-arrow kf-arrow-r" disabled={edge.end} onClick={() => go(1)} aria-label={`${label}: ileri kaydır`}><Icon d={D.right} /></button>
    </div>
  );
}

function GenreGroup({ f, patch, options }: { f: DiscoverFilters; patch: Patch; options: GenreOption[] }) {
  return (
    <div className="kf-opts">
      {options.map((g) => {
        const on = f.genres.includes(g.slug);
        return (
          <button
            key={g.slug}
            type="button"
            aria-pressed={on}
            disabled={!on && g.n === 0}
            onClick={() => patch({ genres: on ? f.genres.filter((x) => x !== g.slug) : [...f.genres, g.slug] })}
            className="kf-opt"
          >
            {g.name}<small>{g.n}</small>
          </button>
        );
      })}
    </div>
  );
}

function OneOf<T extends string>({ value, options, onPick }: { value: T | null; options: readonly { id: T; label: string }[]; onPick: (v: T | null) => void }) {
  return (
    <div className="kf-opts">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onPick(value === o.id ? null : o.id)} className="kf-opt">{o.label}</button>
      ))}
    </div>
  );
}

function BudgetGroup({ f, patch }: { f: DiscoverFilters; patch: Patch }) {
  const max = BUDGETS.length;
  const i = f.budget ? (BUDGETS as readonly number[]).indexOf(f.budget) : max;
  return (
    <div className="kf-budget">
      <output>{f.budget ? `En fazla ${tl(f.budget)}` : "Sınır yok"}</output>
      <input
        type="range" min={0} max={max} step={1} value={i}
        style={{ "--fill": `${(i / max) * 100}%` } as React.CSSProperties}
        aria-label="Takım için en fazla bütçe"
        aria-valuetext={f.budget ? tl(f.budget) : "Sınır yok"}
        onChange={(e) => patch({ budget: BUDGETS[Number(e.target.value)] ?? null })}
      />
      <p><span>{tl(BUDGETS[0])}</span><span>Sınır yok</span></p>
    </div>
  );
}

type Ask = { id: number; text: string; scope: AssistantScope; budget: number | null };

/** Aramanın yazıyla hali: ne istediğini anlat, asistan seçsin. */
function AskBox({ onAsk }: { onAsk: (text: string, budget?: number | null) => void }) {
  const [text, setText] = useState("");
  return (
    <form className="kf-ask" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onAsk(text); }}>
      <label htmlFor="kf-soru">Nasıl bir şey arıyorsun?</label>
      <div className="kf-ask-row">
        <input id="kf-soru" value={text} maxLength={600} onChange={(e) => setText(e.target.value)} placeholder="Berserk gibi ama daha kısa bir seri" enterKeyHint="send" autoComplete="off" />
        <button type="submit" disabled={!text.trim()}>Öneri al</button>
      </div>
      <ul aria-label="Hazır sorular">
        {MOOD_CARDS.map((m) => (
          <li key={m.title}><button type="button" onClick={() => onAsk(m.prompt, m.budget)}>{m.title}</button></li>
        ))}
      </ul>
    </form>
  );
}

export function DiscoverExplorer({
  catalog, spotlight, tiles, rails, syncLabel, aiStatus, libraryCount, isAdmin,
}: {
  aiStatus: PublicAiStatus;
  libraryCount: number;
  isAdmin: boolean;
  catalog: DiscoverSeries[];
  spotlight: SpotlightSeries[];
  tiles: GenreTile[];
  rails: Rail[];
  syncLabel: string | null;
}) {
  const params = useSearchParams();
  const urlQuery = filterQuery(parseFilters(params));
  const [f, setF] = useState<DiscoverFilters>(() => parseFilters(params));
  const [panel, setPanel] = useState<Panel | null>(null);
  const written = useRef(urlQuery);
  const sheet = useRef<HTMLDialogElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);

  const patch: Patch = (p) => setF((x) => ({ ...x, shown: PAGE, ...p }));

  const [ask, setAsk] = useState<Ask | null>(null);
  const chat = f.chat && aiStatus.ready;
  const askAssistant = (text: string, scope: AssistantScope, budget: number | null) => {
    setPanel(null);
    setAsk((a) => ({ id: (a?.id ?? 0) + 1, text: text.trim().slice(0, 600), scope, budget }));
    setF((x) => ({ ...x, chat: true }));
  };
  const closeChat = () => { setAsk(null); setF((x) => ({ ...x, chat: false })); };

  // Seçimler adres çubuğunda durur: geri tuşu ve paylaşılan bağlantı aynı listeyi açar.
  const query = filterQuery(f);
  useEffect(() => {
    if (query === written.current) return;
    const t = setTimeout(() => {
      written.current = query;
      window.history.replaceState(null, "", query ? `/kesfet?${query}` : "/kesfet");
    }, 250);
    return () => clearTimeout(t);
  }, [query]);
  // Adres dışarıdan değiştiyse (menüden yeniden Keşfet'e basmak gibi) seçimler ona uyar.
  useEffect(() => {
    if (urlQuery === written.current) return;
    written.current = urlQuery;
    setF(parseFilters(new URLSearchParams(urlQuery)));
  }, [urlQuery]);

  // Liste değişince kullanıcı sayfanın aşağısında kalmasın.
  const listKey = filterQuery({ ...f, shown: PAGE });
  const lastKey = useRef(listKey);
  useEffect(() => {
    if (lastKey.current === listKey) return;
    lastKey.current = listKey;
    const el = top.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start", behavior: "instant" });
  }, [listKey]);

  useEffect(() => {
    if (!panel) return;
    const down = (e: PointerEvent) => { if (!bar.current?.contains(e.target as Node)) setPanel(null); };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      bar.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus();
      setPanel(null);
    };
    addEventListener("pointerdown", down);
    addEventListener("keydown", key);
    return () => { removeEventListener("pointerdown", down); removeEventListener("keydown", key); };
  }, [panel]);

  const live = useDeferredValue(f);
  const found = useMemo(() => applyFilters(catalog, live), [catalog, live]);
  const allGenres = useMemo(() => genreOptions(catalog), [catalog]);
  const genres = useMemo(() => {
    const n = new Map(genreOptions(found).map((g) => [g.slug, g.n]));
    return allGenres.map((g) => ({ ...g, n: n.get(g.slug) ?? 0 }));
  }, [allGenres, found]);

  const browsing = isBrowsing(f);
  const n = filterCount(f);
  const genreName = (slug: string) => allGenres.find((g) => g.slug === slug)?.name ?? slug;
  const lengthName = LENGTHS.find((l) => l.id === f.length)?.label;
  const statusName = STATUSES.find((x) => x.id === f.status)?.label;
  const clear = () => setF(NO_FILTER);
  const handOver = () => askAssistant(askFromFilters(f, f.genres.map(genreName)), "all", f.budget);

  const chips: { key: string; label: string; off: Partial<DiscoverFilters> }[] = [
    ...(f.q.trim() ? [{ key: "q", label: `“${f.q.trim()}”`, off: { q: "" } }] : []),
    ...f.genres.map((g) => ({ key: g, label: genreName(g), off: { genres: f.genres.filter((x) => x !== g) } })),
    ...(f.budget ? [{ key: "b", label: `En fazla ${tl(f.budget)}`, off: { budget: null } }] : []),
    ...(lengthName ? [{ key: "l", label: lengthName, off: { length: null } }] : []),
    ...(statusName ? [{ key: "s", label: statusName, off: { status: null } }] : []),
  ];

  const groups: Record<Panel, React.ReactNode> = {
    tur: <GenreGroup f={f} patch={patch} options={genres} />,
    butce: <BudgetGroup f={f} patch={patch} />,
    uzunluk: <OneOf value={f.length} options={LENGTHS} onPick={(length) => patch({ length })} />,
    durum: <OneOf value={f.status} options={STATUSES} onPick={(status) => patch({ status })} />,
  };
  const triggers: { id: Panel; label: string; on: boolean }[] = [
    { id: "tur", label: f.genres.length === 1 ? genreName(f.genres[0]) : f.genres.length ? `${f.genres.length} tür` : "Tür", on: f.genres.length > 0 },
    { id: "butce", label: f.budget ? `≤ ${tl(f.budget)}` : "Bütçe", on: !!f.budget },
    { id: "uzunluk", label: lengthName ?? "Uzunluk", on: !!f.length },
    { id: "durum", label: statusName ?? "Durum", on: !!f.status },
  ];
  const sortSelect = (
    <select value={f.sort} onChange={(e) => patch({ sort: e.target.value as DiscoverFilters["sort"] })} aria-label="Sıralama" className="kf-sort">
      {SORTS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
  );

  return (
    <div className="kf">
      <div className="mag-in kf-head">
        <h1 className="mag-page-h1">Keşfet</h1>
        <p>{catalog.length} Türkçe seri, takımının toplam fiyatıyla.{syncLabel ? ` Fiyatlar ${syncLabel} itibarıyla.` : ""}</p>
        {aiStatus.ready && !chat && <AskBox onAsk={(text, budget) => askAssistant(text, "tr_stock", budget ?? f.budget)} />}
      </div>

      <div ref={top} className="kf-top" />
      {chat && (
        <div className="mag-in">
          <MangaAssistant
            key={ask?.id ?? 0}
            aiStatus={aiStatus}
            liveSeriesCount={catalog.length}
            libraryCount={libraryCount}
            isAdmin={isAdmin}
            initialQuery={ask?.text}
            initialScope={ask?.scope ?? "tr_stock"}
            initialStatus={f.status === "bitmis" ? "completed" : f.status === "suren" ? "ongoing" : "any"}
            initialBudget={ask?.budget ?? null}
            onClose={closeChat}
          />
        </div>
      )}
      {!chat && <>
      <div ref={bar} className="kf-bar">
        <div className="mag-in kf-bar-in">
          <label className="kf-find">
            <Icon d={D.search} />
            <span className="sr-only">Seri, yazar veya yayınevi ara</span>
            <input type="search" value={f.q} maxLength={80} onChange={(e) => patch({ q: e.target.value })} placeholder="Seri, yazar, yayınevi" enterKeyHint="search" autoComplete="off" />
          </label>
          <button type="button" className={`kf-trig kf-only-m ${n ? "kf-trig-on" : ""}`} onClick={() => sheet.current?.showModal()}>
            <Icon d={D.tune} />Filtrele{n ? ` (${n})` : ""}
          </button>
          {triggers.map((t) => (
            <div key={t.id} className="kf-only-d kf-pop-w">
              <button
                type="button"
                className={`kf-trig ${t.on ? "kf-trig-on" : ""}`}
                aria-expanded={panel === t.id}
                aria-controls={`kf-${t.id}`}
                onClick={() => setPanel(panel === t.id ? null : t.id)}
              >
                {t.label}<Icon d={D.down} className="size-3.5" />
              </button>
              {panel === t.id && <div id={`kf-${t.id}`} className={`kf-pop kf-pop-${t.id}`}>{groups[t.id]}</div>}
            </div>
          ))}
          <div className="kf-only-d">{sortSelect}</div>
        </div>
      </div>

      <dialog ref={sheet} className="kf-sheet" aria-label="Filtreler" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <div className="kf-sheet-in">
          <header>
            <h2>Filtrele</h2>
            {n > 0 && <button type="button" className="kf-clear" onClick={() => patch({ genres: [], budget: null, length: null, status: null })}>Temizle</button>}
            <button type="button" className="kf-x" onClick={() => sheet.current?.close()} aria-label="Kapat"><Icon d={D.x} className="size-5" /></button>
          </header>
          <div className="kf-sheet-b">
            <h3>Takım bütçesi</h3>{groups.butce}
            <h3>Durum</h3>{groups.durum}
            <h3>Uzunluk</h3>{groups.uzunluk}
            <h3>Tür</h3>{groups.tur}
            <h3>Sıralama</h3>
            <OneOf value={f.sort} options={SORTS} onPick={(sort) => patch({ sort: sort ?? "populer" })} />
          </div>
          <button type="button" className="btn-primary kf-done" onClick={() => sheet.current?.close()}>
            {found.length ? `${found.length} seriyi göster` : "Seri bulunamadı"}
          </button>
        </div>
      </dialog>

      {browsing && (
        <div className="mag-in kf-browse">
          <Spotlight pool={spotlight} />

          {tiles.length > 0 && (
            <section aria-labelledby="kf-turler">
              <div className="mag-hd"><h2 id="kf-turler">Canın ne çekiyor?</h2><Link href="/tur">Bütün türler</Link></div>
              <ul className="kf-tiles">
                {tiles.map((t) => (
                  <li key={t.slug}>
                    <button type="button" onClick={() => patch({ genres: [t.slug] })} className="kf-tile">
                      <span><b>{t.name}</b><small>{t.n} seri</small></span>
                      <span className="kf-tile-cv" aria-hidden><Cover title={t.title} url={t.coverUrl} fillContainer small sizes="140px" /></span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {rails.map((r) => (
            <section key={r.id} aria-labelledby={`kf-raf-${r.id}`}>
              <div className="mag-hd">
                <div><h2 id={`kf-raf-${r.id}`}>{r.title}</h2><p className="mag-sm mt-1">{r.note}</p></div>
                <button type="button" className="kf-more" onClick={() => setF(r.filters)}>Tümünü gör</button>
              </div>
              <Scroller label={r.title} className="kf-rail">
                {r.items.map((s) => <li key={s.id}><SeriesCard s={s} /></li>)}
              </Scroller>
            </section>
          ))}
        </div>
      )}

      <section className="mag-in kf-results" aria-labelledby="kf-sonuc">
        <div className="mag-hd">
          <h2 id="kf-sonuc" aria-live="polite">{browsing ? "Bütün seriler" : `${found.length} seri`}</h2>
          {!browsing && <button type="button" className="kf-more" onClick={clear}>Keşfet&apos;e dön</button>}
        </div>
        {chips.length > 0 && (
          <div className="kf-chips">
            {chips.map((c) => (
              <button key={c.key} type="button" onClick={() => patch(c.off)} aria-label={`${c.label} seçimini kaldır`}>{c.label}<Icon d={D.x} className="size-3.5" /></button>
            ))}
          </div>
        )}

        {found.length ? (
          <ul className="kf-grid">
            {found.slice(0, f.shown).map((s, i) => <li key={s.id}><SeriesCard s={s} eager={!browsing && i < 6} /></li>)}
          </ul>
        ) : (
          <div className="mag-panel kf-empty">
            <b>Bu seçimlere uyan seri yok.</b>
            <p>{aiStatus.ready ? "Aynı isteği asistana ilet, en yakın serileri o bulsun." : "Yukarıdaki seçimlerden birini kaldır ya da baştan başla."}</p>
            <div className="flex flex-wrap justify-center gap-2.5">
              {aiStatus.ready && <button type="button" className="btn-primary px-6 text-sm" onClick={handOver}>Asistana sor</button>}
              <button type="button" className="glass-btn px-6 text-sm" onClick={clear}>Seçimleri temizle</button>
            </div>
          </div>
        )}
        {aiStatus.ready && f.q.trim().length > 2 && found.length > 0 && found.length <= 6 && (
          <p className="kf-hand">Aradığın bu değil mi? <button type="button" onClick={handOver}>Asistana sor</button></p>
        )}
        {f.shown < found.length && (
          <div className="flex justify-center pt-8">
            <button type="button" onClick={() => patch({ shown: f.shown + PAGE })} className="btn-primary px-6 text-sm">
              Daha fazla göster ({found.length - f.shown} kaldı)
            </button>
          </div>
        )}
      </section>
      </>}
    </div>
  );
}
