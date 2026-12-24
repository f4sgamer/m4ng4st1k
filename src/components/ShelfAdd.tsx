"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { SearchSuggestion } from "@/db/queries";
import { Cover } from "./Cover";
import { SHELF_ADDED_EVENT } from "./Motion";
import { Confetti } from "./ShelfArt";

export type AddableSeries = { slug: string; title: string; publisher: string; volumes: number; coverUrl: string | null; reason?: string };

/**
 * Bir seriyi tek adımda rafa ekleme penceresi: "kaç cildin var?" sürgüsüyle 1..N ciltleri ekler.
 * Ekleme başarılı olunca konfeti patlar ve kitaplık yenilenir; yeni sırt rafa "YENİ" etiketiyle düşer.
 */
export function AddSeriesDialog({ series, onClose }: { series: AddableSeries; onClose: () => void }) {
  const router = useRouter();
  const max = Math.max(1, series.volumes);
  const [upTo, setUpTo] = useState(1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    boxRef.current?.querySelector<HTMLElement>("input,button")?.focus();
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);

  const add = async (n: number | null) => {
    setBusy(true);
    setErr(null);
    const r = await fetch("/api/ben", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "ownSeries", slug: series.slug, upTo: n }),
    }).catch(() => null);
    setBusy(false);
    if (r?.status === 401) {
      location.href = `/giris?don=${encodeURIComponent(location.pathname)}`;
      return;
    }
    if (!r?.ok) {
      const j = (await r?.json().catch(() => null)) as { error?: string } | null;
      setErr(j?.error ?? "Eklenemedi, bağlantını kontrol et.");
      return;
    }
    setDone(true);
    dispatchEvent(new Event(SHELF_ADDED_EVENT));
    router.refresh();
    setTimeout(onClose, 1500);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onClick={onClose}>
      <div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${series.title} rafına ekle`}
        className="shelf-dialog relative w-full max-w-md overflow-visible rounded-2xl border border-(--glass-border) bg-(--c-card-solid) p-5 text-(--c-text)"
        onClick={(e) => e.stopPropagation()}
      >
        {done && <Confetti />}
        <div className="flex gap-4">
          <div className="mag-cv w-24 shrink-0 self-start">
            <Cover title={series.title} url={series.coverUrl} fillContainer sizes="96px" small eager />
          </div>
          <div className="min-w-0">
            {series.reason && <p className="text-[11px] font-extrabold text-accent2">{series.reason}</p>}
            <h3 className="font-display text-lg leading-tight">{series.title}</h3>
            <p className="mt-1 text-xs font-semibold text-muted">
              {series.publisher} · {series.volumes} cilt
            </p>
            <Link href={`/seri/${series.slug}`} className="mt-1 inline-block text-xs font-extrabold underline">
              Seri sayfasına git
            </Link>
          </div>
        </div>

        {done ? (
          <p className="mt-5 text-center font-display text-xl text-accent2" role="status">
            Rafına eklendi! 
          </p>
        ) : (
          <>
            {max > 1 && (
              <label className="mt-5 block">
                <span className="flex items-baseline justify-between text-sm font-extrabold">
                  Kaç cildi var?
                  <b className="font-display text-2xl">
                    1–{upTo}
                    <span className="ml-1 font-sans text-xs text-muted">/ {max}</span>
                  </b>
                </span>
                <input
                  type="range"
                  min={1}
                  max={max}
                  value={upTo}
                  onChange={(e) => setUpTo(Number(e.target.value))}
                  className="shelf-range mt-2 w-full"
                />
              </label>
            )}
            {err && <p className="mt-3 text-sm font-bold text-price">{err}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => add(upTo)} className="btn-primary flex-1 text-sm">
                {busy ? "Ekleniyor…" : max > 1 ? `${upTo} cildi rafıma ekle` : "Rafıma ekle"}
              </button>
              {max > 1 && upTo !== max && (
                <button type="button" disabled={busy} onClick={() => add(null)} className="glass-btn text-sm">
                  Tüm seri ({max})
                </button>
              )}
              <button type="button" onClick={onClose} className="glass-btn text-sm">
                Vazgeç
              </button>
            </div>
            <p className="mt-3 text-[11px] text-muted">Tek tek cilt seçmek için seri sayfasındaki cilt kutucuklarını da kullanabilirsin.</p>
          </>
        )}
      </div>
    </div>
  );
}

/** Kitaplık içinden anlık arama ile rafa seri ekleme kutusu. */
export function ShelfQuickAdd({ ownedSlugs, onPick, autoFocus = false }: { ownedSlugs: Set<string>; onPick: (s: AddableSeries) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<SearchSuggestion["series"]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) {
      setRes([]);
      return;
    }
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      fetch(`/api/ara/oneri?q=${encodeURIComponent(t)}`, { signal: ctl.signal })
        .then((r) => (r.ok ? (r.json() as Promise<SearchSuggestion>) : null))
        .then((d) => setRes(d?.series ?? []))
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 220);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [q]);

  return (
    <div className="shelf-quickadd">
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-lg" aria-hidden>
          ＋
        </span>
        <input
          type="search"
          value={q}
          autoFocus={autoFocus}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Rafına seri ekle: Berserk, One Piece, Junji Ito…"
          aria-label="Rafına eklemek için seri ara"
          className="mag-input w-full !pl-9"
        />
      </div>
      {q.trim().length >= 2 && (
        <ul className="mt-2 divide-y divide-(--c-line) overflow-hidden rounded-2xl border border-(--glass-border) bg-(--c-card-solid)">
          {loading && !res.length && <li className="p-3 text-xs font-bold text-muted">Aranıyor…</li>}
          {!loading && !res.length && <li className="p-3 text-xs font-bold text-muted">Seri bulunamadı. Barkod tarayarak da ekleyebilirsin.</li>}
          {res.map((s) => {
            const own = ownedSlugs.has(s.slug);
            return (
              <li key={s.slug} className="flex items-center gap-3 p-2.5">
                <div className="mag-cv w-10 shrink-0">
                  <Cover title={s.title} url={s.coverUrl} fillContainer sizes="40px" small />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-extrabold">{s.title}</p>
                  <p className="truncate text-[11px] font-semibold text-muted">
                    {s.publisher} · {s.volumes} cilt
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onPick({ slug: s.slug, title: s.title, publisher: s.publisher, volumes: s.volumes, coverUrl: s.coverUrl })}
                  className={own ? "glass-btn shrink-0 text-xs" : "btn-primary shrink-0 text-xs"}
                >
                  {own ? "Cilt ekle" : "Rafa ekle"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Başkasının rafından, ziyaretçinin rafında olmayan serileri tek tıkla ekleme ızgarası. */
export function AddableGrid({ items, loggedIn }: { items: AddableSeries[]; loggedIn: boolean }) {
  const [adding, setAdding] = useState<AddableSeries | null>(null);
  return (
    <>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {items.map((s) => (
          <li key={s.slug} className="flex flex-col gap-1.5">
            <Link href={`/seri/${s.slug}`} className="mag-cv" prefetch={false}>
              <Cover title={s.title} url={s.coverUrl} fillContainer sizes="120px" small />
            </Link>
            <p className="line-clamp-2 text-xs font-extrabold">{s.title}</p>
            {loggedIn ? (
              <button type="button" onClick={() => setAdding(s)} className="glass-btn !min-h-8 text-[11px]">
                ＋ Rafıma ekle
              </button>
            ) : (
              <Link href={`/giris?don=${encodeURIComponent(`/seri/${s.slug}`)}`} className="glass-btn !min-h-8 text-[11px]">
                ＋ Rafıma ekle
              </Link>
            )}
          </li>
        ))}
      </ul>
      {adding && <AddSeriesDialog series={adding} onClose={() => setAdding(null)} />}
    </>
  );
}
