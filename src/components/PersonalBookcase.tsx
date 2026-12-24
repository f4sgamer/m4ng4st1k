"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { ShelfSuggestion } from "@/db/queries";
import { SHELF_STATUS, buildPersonalShelves, hasStatus, spineSize, spineStyle, type PersonalShelfItem, type PersonalShelfRow, type ShelfStatus } from "@/lib/shelf";
import { DEFAULT_SHELF_PREFS, MAX_PINNED, SHELF_GROUPS, SHELF_SORTS, SHELF_VIEWS, type ShelfPrefs, type ShelfView } from "@/lib/shelf-prefs";
import { fold } from "@/lib/text";
import { Cover } from "./Cover";
import { PersonalNotebook, type NotebookBook } from "./PersonalNotebook";
import { AddSeriesDialog, ShelfQuickAdd, type AddableSeries } from "./ShelfAdd";
import { ShelfAmbient, ShelfDecor, decorSlots } from "./ShelfArt";
import { ShelfCustomizer } from "./ShelfCustomizer";
import { SHELF_ADD_EVENT } from "./ShelfProgress";
import { SeriesSheet } from "./library/SeriesSheet";

type Pop = { s: PersonalShelfItem; x: number; y: number; below: boolean };
const VIEW_ICONS: Record<ShelfView, string> = {
  sirt: "M5 4h3.5v16H5zM10.5 7H14v13h-3.5zM16 5l3.2-.6L21 19.4l-3.2.6z",
  kapak: "M4 4h7v16H4zM13 4h7v16h-7z",
  liste: "M4 6h3M4 12h3M4 18h3M10 6h10M10 12h10M10 18h10",
};
const VIEW_SHORT: Record<ShelfView, string> = { sirt: "Sırt", kapak: "Kapak", liste: "Liste" };

type NoteMeta = Record<number, { hasNote: boolean; rating: number | null }>;

/**
 * Kullanıcının özel kitaplığı (/kitapligim ve herkese açık /raf/[handle]).
 * Temalı ahşap raflar, yan sırt ya da kapak görünümü, vitrin, biblolar, ortam animasyonu,
 * "Ne okusam?" zar atma, rafa hızlı ekleme ve öneri boşlukları içerir.
 * Raf sahibi bir kitaba dokununca ciltlerini yönettiği panel (SeriesSheet) açılır;
 * herkese açık rafta gezen kişi ise serinin not defterini görür.
 */
export function PersonalBookcase({
  rows,
  initialPrefs = DEFAULT_SHELF_PREFS,
  title = "Rafım",
  intro,
  readOnly = false,
  editable = false,
  publicHandle,
  suggestions = [],
}: {
  rows: PersonalShelfRow[];
  initialPrefs?: ShelfPrefs;
  title?: string;
  intro?: string;
  readOnly?: boolean;
  /** Raf sahibi: özelleştirme, hızlı ekleme ve öneri boşlukları açılır */
  editable?: boolean;
  publicHandle?: string;
  suggestions?: ShelfSuggestion[];
}) {
  const router = useRouter();
  const [prefs, setPrefs] = useState(initialPrefs);
  const [saved, setSaved] = useState(initialPrefs);
  const [customizing, setCustomizing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<string | null>(null);
  const [status, setStatus] = useState<ShelfStatus | null>(null);
  const [sheet, setSheet] = useState<PersonalShelfItem | null>(null);
  const [pop, setPop] = useState<Pop | null>(null);
  const [activeBook, setActiveBook] = useState<NotebookBook | null>(null);
  const [noteState, setNoteState] = useState<NoteMeta>({});
  const [pulling, setPulling] = useState<number | null>(null);
  const [rolling, setRolling] = useState<number | null>(null);
  const [picked, setPicked] = useState<PersonalShelfItem | null>(null);
  const [adding, setAdding] = useState<AddableSeries | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const rollTimer = useRef<ReturnType<typeof setInterval>>(undefined);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dq = useDeferredValue(q);

  useEffect(() => () => clearInterval(rollTimer.current), []);

  // Sayfadaki diğer "Kitap ekle" düğmeleri (rozet teşviki, boş durum) hızlı ekleme kutusunu açar.
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!editable) return;
    const open = () => {
      setQuickOpen(true);
      // Kitaplık bölümü gizliyse önce görünür olmasını bekle.
      requestAnimationFrame(() => requestAnimationFrame(() => rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })));
    };
    addEventListener(SHELF_ADD_EVENT, open);
    return () => removeEventListener(SHELF_ADD_EVENT, open);
  }, [editable]);

  const shelves = useMemo(() => buildPersonalShelves(rows, { group: prefs.group, sort: prefs.sort }), [rows, prefs.group, prefs.sort]);
  const allItems = useMemo(() => shelves.flatMap((s) => s.items), [shelves]);
  const total = allItems.length;
  const ownedSlugs = useMemo(() => new Set(rows.map((r) => r.slug)), [rows]);
  const pinnedItems = useMemo(
    () => prefs.pinned.map((id) => allItems.find((i) => i.id === id)).filter((x): x is PersonalShelfItem => Boolean(x)),
    [prefs.pinned, allItems],
  );

  const view = useMemo(() => {
    const words = fold(dq).split(" ").filter(Boolean);
    return shelves
      .map((s) => ({ ...s, items: s.items.filter((i) => (!status || hasStatus(i, status)) && words.every((w) => i.find.includes(w))) }))
      .filter((s) => s.items.length && (!only || s.id === only));
  }, [shelves, dq, only, status]);
  const statuses = useMemo(
    () => (Object.keys(SHELF_STATUS) as ShelfStatus[]).map((id) => ({ id, n: allItems.filter((i) => hasStatus(i, id)).length })).filter((x) => x.n > 0 || x.id === status),
    [allItems, status],
  );
  const filtered = Boolean(dq || only || status);

  const itemMap = useMemo(() => new Map(allItems.map((i) => [i.id, i] as const)), [allItems]);

  const hidePop = () => {
    clearTimeout(timer.current);
    setPop(null);
  };

  const showPop = (e: React.SyntheticEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-id]");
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
      setPop({ s, x: Math.min(Math.max(r.x + r.width / 2, half), innerWidth - half), y: below ? r.bottom + 8 : r.top - 8, below });
    }, 80);
  };

  const openNotebook = useCallback((s: PersonalShelfItem) => {
    clearTimeout(timer.current);
    setPop(null);
    setPicked(null);
    setPulling(s.id);
    setTimeout(() => {
      setPulling(null);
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
    }, 160);
  }, []);

  const handleSaved = useCallback((seriesId: number, hasNote: boolean, rating: number | null) => {
    setNoteState((prev) => ({ ...prev, [seriesId]: { hasNote, rating } }));
  }, []);

  const metaOf = (s: PersonalShelfItem) => ({
    hasNote: noteState[s.id]?.hasNote ?? s.hasNote,
    rating: noteState[s.id] !== undefined ? noteState[s.id].rating : s.rating,
  });

  /** "Ne okusam?": sırtlar arasında kısa bir ışık turu, sonra okunmamış cildi olan bir seri seçilir. */
  const rollDice = () => {
    const visible = view.flatMap((s) => s.items);
    if (!visible.length) return;
    const unread = visible.filter((i) => i.readCount < i.volumes);
    const pool = unread.length ? unread : visible;
    const final = pool[Math.floor(Math.random() * pool.length)];
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setPicked(null);
    clearInterval(rollTimer.current);
    let n = reduce ? 0 : 12;
    const land = () => {
      setRolling(final.id);
      document.querySelector(`.shelf-sec [data-id="${final.id}"], [data-line="${final.id}"]`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
      setTimeout(() => setPicked(final), reduce ? 0 : 450);
    };
    if (!n) return land();
    rollTimer.current = setInterval(() => {
      setRolling(visible[Math.floor(Math.random() * visible.length)].id);
      if (--n <= 0) {
        clearInterval(rollTimer.current);
        land();
      }
    }, 95);
  };

  const postPrefs = async (p: ShelfPrefs): Promise<ShelfPrefs | null> => {
    setSaveMsg(null);
    const r = await fetch("/api/ben/raf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(p),
    }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { error?: string; prefs?: ShelfPrefs } | null;
    if (r?.ok && j?.prefs) return j.prefs;
    setSaveMsg(j?.error ?? "Tercihin kaydedilemedi. Bağlantını kontrol et.");
    return null;
  };

  /** Araç çubuğundaki görünüm / sıralama / vitrin değişiklikleri: raf sahibinde kendiliğinden kaydedilir. */
  const quick = (patch: Partial<ShelfPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    if ("group" in patch) setOnly(null);
    if (!editable) return;
    setSaved(next);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void postPrefs(next), 700);
  };

  const savePrefs = async () => {
    clearTimeout(saveTimer.current);
    setSaving(true);
    const ok = await postPrefs(prefs);
    setSaving(false);
    if (!ok) return;
    setPrefs(ok);
    setSaved(ok);
    setCustomizing(false);
    router.refresh();
  };

  /** Kitap raftan çekilir gibi öne çıkar, sonra panel (sahip) ya da not defteri (ziyaretçi) açılır. */
  const openBook = (s: PersonalShelfItem) => {
    if (!editable) return openNotebook(s);
    clearTimeout(timer.current);
    setPop(null);
    setPicked(null);
    setPulling(s.id);
    setTimeout(() => {
      setPulling(null);
      setSheet(s);
    }, 160);
  };
  const action = editable ? "Ciltlerini aç" : "Not defterini aç";

  const cancelCustomize = useCallback(() => {
    setPrefs(saved);
    setCustomizing(false);
    setSaveMsg(null);
  }, [saved]);

  let idx = 0;
  // Rafın çoğu yeniyse etiket bir şey anlatmaz; yalnızca az sayıda yeni seri varken gösterilir.
  const markNew = allItems.filter((i) => i.fresh).length <= Math.max(3, total / 4);
  // Sahip rafında başlık/tanıtım değişikliği canlı önizlenir; herkese açık sayfada bunlar zaten üst bantta.
  const shownTitle = editable ? prefs.title || title : title;
  const shownBio = editable ? prefs.bio : "";

  const spine = (s: PersonalShelfItem) => {
    const { w, h } = spineSize(s);
    const st = spineStyle(s);
    const m = metaOf(s);
    const readPct = Math.round((s.readCount / Math.max(1, s.volumes)) * 100);
    const i = idx++;
    const cls = [
      "spine",
      `spine-${st.kind}`,
      s.complete && "spine-complete",
      rolling === s.id && "spine-roll",
      pulling === s.id && "spine-pulling",
    ]
      .filter(Boolean)
      .join(" ");
    return (
      <li key={s.id} className="relative">
        {markNew && s.fresh && <span className="spine-new" style={{ "--h": `${h / 16}rem` } as React.CSSProperties}>YENİ</span>}
        <button
          type="button"
          data-id={s.id}
          onClick={() => openBook(s)}
          className={cls}
          aria-label={`${s.title}, ${s.volumes} cilt${s.complete ? ", tam seri" : ""}. ${action}`}
          style={
            {
              width: `${w / 16}rem`,
              height: `${h / 16}rem`,
              "--tone": st.back,
              "--ink2": st.ink,
              "--i": Math.min(i, 48),
              "--read": `${readPct}%`,
            } as React.CSSProperties
          }
        >
          {prefs.pinned.includes(s.id) && <span className="spine-ribbon" aria-hidden />}
          {m.hasNote && <span className="spine-dot" title="Kişisel not var" />}
          <span className="spine-title">{s.name}</span>
          <span className="spine-n">{s.volumes}</span>
          {s.readCount > 0 && <span className="spine-read" aria-hidden />}
        </button>
      </li>
    );
  };

  const faceCover = (s: PersonalShelfItem) => {
    const i = idx++;
    const m = metaOf(s);
    return (
      <li key={s.id} className="relative">
        {markNew && s.fresh && <span className="spine-new spine-new-face">YENİ</span>}
        <button
          type="button"
          data-id={s.id}
          onClick={() => openBook(s)}
          className={`face ${rolling === s.id ? "spine-roll" : ""} ${pulling === s.id ? "spine-pulling" : ""} ${s.complete ? "face-complete" : ""}`}
          style={{ "--i": Math.min(i, 48) } as React.CSSProperties}
          aria-label={`${s.title}, ${s.volumes} cilt. ${action}`}
        >
          <Cover title={s.name} url={s.coverUrl} fillContainer sizes="112px" small />
          <span className="face-n">{s.volumes}</span>
          {s.readCount > 0 && <span className="face-read" style={{ width: "100%", transform: `scaleX(${s.readCount / Math.max(1, s.volumes)})` }} aria-hidden />}
          {m.hasNote && <span className="spine-dot" title="Kişisel not var" />}
        </button>
      </li>
    );
  };

  const line = (s: PersonalShelfItem) => {
    const m = metaOf(s);
    return (
      <li key={s.id}>
        <button
          type="button"
          onClick={() => openBook(s)}
          className={`shelf-line ${rolling === s.id ? "spine-roll" : ""}`}
          data-line={s.id}
          aria-label={`${s.title}, ${s.volumes} cilt, ${s.readCount} okundu. ${action}`}
        >
          <span className="shelf-line-cv"><Cover title={s.name} url={s.coverUrl} fillContainer sizes="46px" small compact /></span>
          <span className="min-w-0 flex-1">
            <b className="block truncate text-[15px]">{s.title}</b>
            <span className="block truncate text-xs text-muted">{[s.author, s.publisher].filter(Boolean).join(" · ")}</span>
            <span className="read-bar mt-1.5 block"><i style={{ transform: `scaleX(${s.readCount / Math.max(1, s.volumes)})` }} /></span>
          </span>
          <span className="shrink-0 text-right">
            <b className="block font-display text-base font-normal">{s.volumes}<span className="text-xs text-muted"> / {Math.max(s.volumes, s.totalVolumes)}</span></b>
            <span className="block text-[11px] font-bold text-muted">{m.rating ? `${m.rating} / 5 puan` : s.readCount ? `${s.readCount} okundu` : "Başlanmadı"}</span>
          </span>
        </button>
      </li>
    );
  };

  const isEmpty = total === 0;

  return (
    <div ref={rootRef} className="scroll-mt-24">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="mag-section-h2">{shownTitle}</h2>
          {shownBio && <p className="mt-1 max-w-2xl font-serif text-[15px] italic">“{shownBio}”</p>}
          {(intro || total > 0) && <p className="mt-1 text-sm text-muted">{intro ?? `${total} seri, ${allItems.reduce((n, i) => n + i.volumes, 0)} cilt`}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {total > 1 && (
            <button type="button" onClick={rollDice} className="glass-btn text-sm" title="Rafından rastgele bir seri seç">
              Ne okusam?
            </button>
          )}
          {editable && (
            <>
              <button type="button" onClick={() => setCustomizing(true)} className="glass-btn text-sm">
                Özelleştir
              </button>
              <button type="button" onClick={() => setQuickOpen((o) => !o)} aria-expanded={quickOpen} className="btn-primary text-sm">
                Kitap ekle
              </button>
            </>
          )}
        </div>
      </div>

      {editable && (quickOpen || isEmpty) && (
        <div className="shelf-add-panel mb-5">
          <ShelfQuickAdd ownedSlugs={ownedSlugs} onPick={setAdding} autoFocus={quickOpen} />
          <p className="mt-2 text-[11px] font-semibold text-muted">
            Elinde kitap mı var? <Link href="/tara" className="underline">Barkodunu tara</Link>, saniyeler içinde rafına dizilsin.
          </p>
        </div>
      )}

      {!isEmpty && (
        <div className="mb-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Kitaplıkta ara"
              placeholder="Seri, yazar ya da yayınevi ara"
              className="mag-input min-w-0 flex-[1_1_14rem]"
            />
            <div className="seg w-full sm:w-auto" role="group" aria-label="Görünüm">
              {(Object.keys(SHELF_VIEWS) as ShelfView[]).map((v) => (
                <button key={v} type="button" aria-pressed={prefs.view === v} onClick={() => quick({ view: v })} title={SHELF_VIEWS[v]}>
                  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d={VIEW_ICONS[v]} />
                  </svg>
                  {VIEW_SHORT[v]}
                </button>
              ))}
            </div>
            <select value={prefs.sort} onChange={(e) => quick({ sort: e.target.value as ShelfPrefs["sort"] })} aria-label="Sırala" className="mag-select min-w-0 flex-1 sm:flex-none">
              {Object.entries(SHELF_SORTS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <select value={prefs.group} onChange={(e) => quick({ group: e.target.value as ShelfPrefs["group"] })} aria-label="Raflara ayır" className="mag-select min-w-0 flex-1 sm:flex-none">
              {Object.entries(SHELF_GROUPS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Süz">
            <button type="button" aria-pressed={!status && !only} onClick={() => (setStatus(null), setOnly(null))} className="lib-chip">
              Hepsi <small>{total}</small>
            </button>
            {statuses.map((x) => (
              <button key={x.id} type="button" aria-pressed={status === x.id} onClick={() => setStatus(status === x.id ? null : x.id)} className="lib-chip">
                {SHELF_STATUS[x.id]} <small>{x.n}</small>
              </button>
            ))}
            {shelves.length > 1 && <span className="my-2 w-px shrink-0 bg-(--c-line)" aria-hidden />}
            {shelves.length > 1 &&
              shelves.map((s) => (
                <button key={s.id} type="button" aria-pressed={only === s.id} onClick={() => setOnly(only === s.id ? null : s.id)} className="lib-chip">
                  {s.name} <small>{s.items.length}</small>
                </button>
              ))}
          </div>
          {saveMsg && !customizing && <p role="alert" className="text-sm font-bold text-price">{saveMsg}</p>}
        </div>
      )}

      <div
        className="bookcase"
        data-shelf-theme={prefs.theme}
        onMouseOver={showPop}
        onMouseLeave={hidePop}
        onFocus={(e) => (e.target as HTMLElement).closest("[data-id]")?.matches(":focus-visible") && showPop(e)}
        onBlur={hidePop}
      >
        {prefs.ambient && <ShelfAmbient theme={prefs.theme} />}

        {pinnedItems.length > 0 && !filtered && (
          <section aria-label="Vitrin" className="vitrin">
            <h3 className="shelf-head">
              <span className="label">Vitrin</span>
            </h3>
            <ul className="vitrin-row">
              {pinnedItems.map((s, i) => (
                <li key={s.id} style={{ "--i": i } as React.CSSProperties}>
                  <button type="button" data-id={s.id} onClick={() => openBook(s)} className="vitrin-book" aria-label={`${s.title}, vitrin. ${action}`}>
                    <Cover title={s.name} url={s.coverUrl} fillContainer sizes="140px" small eager={i < 3} />
                  </button>
                  <span className="vitrin-plate">{s.name}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {isEmpty ? (
          <div className="shelf-empty">
            <p className="font-display text-xl">Rafın seni bekliyor</p>
            <p className="mx-auto mt-1 max-w-md text-sm">
              İlk serini ekle, kitapların burada yan sırtlarıyla dizilsin. Her eklediğin cilt seni yeni bir rozete yaklaştırır.
            </p>
            <div className="shelf-empty-decor" aria-hidden>
              <ShelfDecor kind="plant" />
              <span className="spine spine-ghost" style={{ width: "2.2rem", height: "6.5rem", "--tone": "#e1002d" } as React.CSSProperties}>
                <span className="ghost-plus">＋</span>
              </span>
              <span className="spine spine-ghost" style={{ width: "2.6rem", height: "7.2rem", "--tone": "#0b4f9e" } as React.CSSProperties}>
                <span className="ghost-plus">＋</span>
              </span>
              <ShelfDecor kind="cat" />
            </div>
          </div>
        ) : !view.length ? (
          <div className="px-5 py-12 text-center text-sm text-(--shelf-ink)">
            <p className="font-bold">Bu seçime uyan seri rafında yok.</p>
            <button type="button" onClick={() => (setQ(""), setOnly(null), setStatus(null))} className="glass-btn mt-3 text-xs">Süzgeçleri temizle</button>
          </div>
        ) : (
          <div className={`shelf-bays ${prefs.view === "liste" ? "shelf-bays-list" : ""}`}>
          {view.map((shelf) => {
            const decor = prefs.decor && prefs.view === "sirt" ? decorSlots(shelf.id, shelf.items.length) : new Map();
            const need = Math.max(17, 2.5 + (prefs.view === "kapak" ? shelf.items.length * 7.3 : shelf.items.reduce((n, x) => n + spineSize(x).w / 16 + 0.3, 0) + decor.size * 2.9));
            const done = shelf.items.filter((x) => x.complete).length;
            return (
              <section key={shelf.id} aria-labelledby={`praf-${shelf.id}`} className="shelf-sec" style={{ "--need": `${need}rem` } as React.CSSProperties}>
                <h3 id={`praf-${shelf.id}`} className="shelf-head">
                  <span className="label">{shelf.name}</span>
                  <span className="shelf-count">
                    {shelf.items.length} seri · {shelf.items.reduce((n, x) => n + x.volumes, 0)} cilt
                    {done > 0 && ` · ${done} tam seri`}
                  </span>
                </h3>
                <ul className={prefs.view === "liste" ? "shelf-list" : prefs.view === "kapak" ? "shelf-rows shelf-faces" : "shelf-rows"}>
                  {shelf.items.flatMap((s, i) => {
                    const node = prefs.view === "liste" ? line(s) : prefs.view === "kapak" ? faceCover(s) : spine(s);
                    const d = decor.get(i);
                    return d
                      ? [
                          <li key={`d-${shelf.id}-${i}`} className="decor-slot">
                            <ShelfDecor kind={d} />
                          </li>,
                          node,
                        ]
                      : [node];
                  })}
                </ul>
              </section>
            );
          })}
          </div>
        )}

        {editable && suggestions.length > 0 && !filtered && (
          <section aria-labelledby="praf-oneri" className="shelf-sec shelf-ghosts">
            <h3 id="praf-oneri" className="shelf-head">
              <span className="label">Rafında yer var</span>
              <span className="shelf-count">Zevkine göre öneriler</span>
            </h3>
            <ul className="shelf-rows">
              {suggestions.map((s) => {
                const { w, h } = spineSize({ title: s.title, volumes: s.volumes });
                const st = spineStyle(s);
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setAdding({ slug: s.slug, title: s.title, publisher: s.publisher, volumes: s.volumes, coverUrl: s.coverUrl, reason: s.reason })}
                      className="spine spine-ghost"
                      style={{ width: `${w / 16}rem`, height: `${h / 16}rem`, "--tone": st.back === "#ffffff" ? st.ink : st.back } as React.CSSProperties}
                      aria-label={`${s.title} rafına ekle (${s.reason})`}
                      title={`${s.title} · ${s.reason}`}
                    >
                      <span className="ghost-plus" aria-hidden>＋</span>
                      <span className="spine-title">{s.title.split(" / ")[0]}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      {/* Masaüstünde sırta gelince çıkan önizleme kartı */}
      {pop && (
        <div
          role="tooltip"
          className="shelf-pop hidden lg:flex"
          style={{ left: pop.x, top: pop.y, transform: `translate(-50%, ${pop.below ? "0" : "-100%"})` }}
        >
          <div className="mag-cv w-20 shrink-0 self-start">
            <Cover key={pop.s.id} title={pop.s.name} url={pop.s.coverUrl} fillContainer sizes="80px" eager small />
          </div>
          <div className="min-w-0 flex-1">
            <p className="pop-title">{pop.s.title}</p>
            <p className="pop-line">{pop.s.author ?? pop.s.publisher}</p>
            <p className="pop-line">
              {pop.s.volumes}
              {pop.s.totalVolumes > pop.s.volumes ? ` / ${pop.s.totalVolumes}` : ""} cilt rafında
              {pop.s.complete ? " · Tam seri" : ""}
              {metaOf(pop.s).rating ? ` · ★ ${metaOf(pop.s).rating}/5` : ""}
            </p>
            <div className="pop-bar" aria-hidden>
              <i style={{ width: `${Math.round((pop.s.readCount / Math.max(1, pop.s.volumes)) * 100)}%` }} />
            </div>
            <p className="pop-line">
              {pop.s.readCount ? `${pop.s.readCount} cilt okundu` : "Henüz okunmadı"}
            </p>
            <p className="mt-1.5 text-xs font-extrabold text-accent2">
              {editable ? "Ciltlerini görmek için tıkla" : "Not defterini incelemek için tıkla"}
            </p>
          </div>
        </div>
      )}

      {/* "Ne okusam?" sonucu */}
      {picked && (
        <div className="pick-toast" role="status">
          <div className="mag-cv w-16 shrink-0 self-start">
            <Cover title={picked.name} url={picked.coverUrl} fillContainer sizes="64px" small eager />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-extrabold text-accent2">Rafından seçildi</p>
            <p className="truncate font-display text-lg leading-tight">{picked.title}</p>
            <p className="text-xs font-semibold text-muted">
              {picked.readCount >= picked.volumes
                ? "Hepsini okudun. Yeniden okumaya ne dersin?"
                : picked.readCount
                  ? `${picked.readCount}/${picked.volumes} okundu · ${picked.readCount + 1}. ciltten devam et`
                  : "Henüz başlamadın · 1. ciltten başla"}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button type="button" onClick={() => openBook(picked)} className="btn-primary !min-h-9 text-xs">
                {action}
              </button>
              <Link href={`/seri/${picked.slug}`} className="glass-btn !min-h-9 text-xs">
                Seriye git
              </Link>
              <button type="button" onClick={rollDice} className="glass-btn !min-h-9 text-xs">
                Tekrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setPicked(null);
                  setRolling(null);
                }}
                className="glass-btn !min-h-9 text-xs"
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

      {customizing && (
        <ShelfCustomizer
          prefs={prefs}
          items={allItems}
          onChange={setPrefs}
          onSave={savePrefs}
          onCancel={cancelCustomize}
          saving={saving}
          msg={saveMsg}
        />
      )}

      {adding && <AddSeriesDialog series={adding} onClose={() => setAdding(null)} />}

      {sheet && (
        <SeriesSheet
          item={itemMap.get(sheet.id) ?? sheet}
          rating={metaOf(sheet).rating}
          pinned={prefs.pinned.includes(sheet.id)}
          canPin={prefs.pinned.length < MAX_PINNED}
          onPin={() => quick({ pinned: prefs.pinned.includes(sheet.id) ? prefs.pinned.filter((x) => x !== sheet.id) : [...prefs.pinned, sheet.id] })}
          onRated={(n) => handleSaved(sheet.id, metaOf(sheet).hasNote, n)}
          onNotebook={() => openNotebook(sheet)}
          onClose={(changed) => {
            setSheet(null);
            setRolling(null);
            if (changed) router.refresh();
          }}
        />
      )}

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
