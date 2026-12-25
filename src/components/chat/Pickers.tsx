"use client";
import { BookOpen, Hand, Heart, PawPrint, RefreshCw, Smile, Soup, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CHAT, GIF_CATS, QUICK, STICKERS, gifUrl } from "@/lib/chat-shared";
import type { GifHit } from "@/lib/chat-media";
import type { SearchSuggestion } from "@/db/queries";
import { EMOJI, KAOMOJI } from "./emoji-data";
import { Mini } from "./Mini";
import { Sticker } from "./Sticker";

/** Emoji gruplarının sekme simgeleri (EMOJI ile aynı sırada) */
const TAB_ICONS: LucideIcon[] = [Smile, Hand, Heart, BookOpen, Soup, PawPrint];

const RECENT = "sohbet-emoji";
function recents(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 24) : [];
  } catch { return []; }
}
export function rememberEmoji(e: string) {
  try { localStorage.setItem(RECENT, JSON.stringify([e, ...recents().filter((x) => x !== e)].slice(0, 24))); } catch { /* gizli pencere */ }
}

export function EmojiGrid({ onPick }: { onPick: (e: string) => void }) {
  const [q, setQ] = useState("");
  const [recent] = useState(() => { return [...new Set([...recents(), ...QUICK])].slice(0, 24); });
  const box = useRef<HTMLDivElement>(null);
  const found = useMemo(() => {
    const t = q.trim().toLocaleLowerCase("tr");
    return t ? EMOJI.flatMap((g) => g.items.filter((x) => x.k.includes(t))).map((x) => x.e) : null;
  }, [q]);
  const pick = (e: string) => { rememberEmoji(e); onPick(e); };
  const grid = (list: readonly string[]) => (
    <div className="ch-emojis">
      {list.map((e) => <button key={e} type="button" onClick={() => pick(e)} aria-label={e}>{e}</button>)}
    </div>
  );
  return (
    <div className="ch-pick">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Emoji ara: ağla, ateş, ramen…" aria-label="Emoji ara" className="ch-search" />
      <div className="ch-pick-scroll" ref={box}>
        {found ? (found.length ? grid(found) : <p className="ch-none">Bulunamadı.</p>) : (
          <>
            <h3>Sık kullandıkların</h3>
            {grid(recent)}
            {EMOJI.map((g) => <section key={g.name} data-g={g.name}><h3>{g.name}</h3>{grid(g.items.map((x) => x.e))}</section>)}
          </>
        )}
      </div>
      {!found && (
        <div className="ch-pick-tabs" role="group" aria-label="Emoji grupları">
          {EMOJI.map((g, i) => {
            const Icon = TAB_ICONS[i] ?? Smile;
            return (
            <button key={g.name} type="button" title={g.name} aria-label={g.name}
              onClick={() => { const el = box.current?.querySelector<HTMLElement>(`[data-g="${g.name}"]`); if (el && box.current) box.current.scrollTop = el.offsetTop - box.current.offsetTop; }}><Icon /></button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function GifGrid({ onPick }: { onPick: (g: GifHit) => void }) {
  const [cat, setCat] = useState("laugh");
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<GifHit[] | null>(null);
  const t = q.trim().toLocaleLowerCase("tr");
  // Türkçe duygu kelimesi bir türe denk geliyorsa o tür, değilse anime adı olarak aranır.
  const cats = t ? GIF_CATS.filter(([, l, k]) => `${l.toLocaleLowerCase("tr")} ${k}`.includes(t)) : GIF_CATS;
  const active = t && cats.length ? (cats.some(([k]) => k === cat) ? cat : cats[0][0]) : cat;
  const anime = t.length >= 3 && !cats.length ? q.trim() : "";
  useEffect(() => {
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      setHits(null);
      try {
        const r = await fetch(`/api/sohbet/gif?${anime ? `q=${encodeURIComponent(anime)}` : `tur=${active}&s=${page}`}`, { signal: ctl.signal });
        setHits(((await r.json()) as { gifs: GifHit[] }).gifs);
      } catch { if (!ctl.signal.aborted) setHits([]); }
    }, anime ? 450 : 0);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [active, anime, page]);
  return (
    <div className="ch-pick">
      <div className="flex gap-2">
        <input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Duygu ya da anime adı (İngilizce)…" aria-label="GIF ara" className="ch-search" />
        {!anime && <button type="button" className="ch-ic" onClick={() => setPage((p) => (p + 1) % 6)} title="Başka GIF'ler" aria-label="Başka GIF'ler"><RefreshCw /></button>}
      </div>
      {cats.length > 0 && (
        <div className="ch-chips" role="group" aria-label="GIF türleri">
          {cats.map(([k, l]) => <button key={k} type="button" aria-pressed={k === active} onClick={() => { setCat(k); setPage(0); }}>{l}</button>)}
        </div>
      )}
      <div className="ch-pick-scroll">
        {!hits ? (
          <div className="ch-gifs" aria-busy>{Array.from({ length: 6 }, (_, i) => <span key={i} className="ch-skel" style={{ aspectRatio: "16/10" }} />)}</div>
        ) : hits.length ? (
          <div className="ch-gifs">
            {hits.map((g) => (
              <button key={g.id} type="button" onClick={() => onPick(g)} title={g.from ?? undefined} style={{ aspectRatio: `${g.w}/${g.h}` }} className="ch-skel">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={gifUrl(g.id)} alt={g.from ? `${g.from} GIF` : "GIF"} loading="lazy" decoding="async" onError={(e) => { e.currentTarget.parentElement!.hidden = true; }} />
              </button>
            ))}
          </div>
        ) : <p className="ch-none">GIF bulunamadı. Başka bir kelime dene.</p>}
        <p className="ch-credit">Anime GIF&apos;leri: nekos.best</p>
      </div>
    </div>
  );
}

export type PickTab = "emoji" | "gif" | "stk" | "kao";
const TABS: [PickTab, string][] = [["emoji", "Emoji"], ["gif", "GIF"], ["stk", "Çıkartma"], ["kao", "Kaomoji"]];

export function PickerPanel({ tab, setTab, onEmoji, onGif, onSticker, onText }: {
  tab: PickTab; setTab: (t: PickTab) => void; onEmoji: (e: string) => void; onGif: (g: GifHit) => void; onSticker: (id: string) => void; onText: (s: string) => void;
}) {
  return (
    <div className="ch-panel" role="dialog" aria-label="Emoji, GIF ve çıkartmalar">
      <div className="ch-tabs" role="tablist">
        {TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === "emoji" && <EmojiGrid onPick={onEmoji} />}
      {tab === "gif" && <GifGrid onPick={onGif} />}
      {tab === "stk" && (
        <div className="ch-pick"><div className="ch-pick-scroll"><div className="ch-stks">
          {STICKERS.map((s) => <button key={s.id} type="button" onClick={() => onSticker(s.id)}><Sticker id={s.id} still /></button>)}
        </div></div></div>
      )}
      {tab === "kao" && (
        <div className="ch-pick"><div className="ch-pick-scroll"><div className="ch-kaos">
          {KAOMOJI.map((k) => <button key={k} type="button" onClick={() => onText(k)}>{k}</button>)}
        </div></div></div>
      )}
    </div>
  );
}

/* ---------- Manga arama ---------- */

export type MangaPick = { kind: "seri" | "manga"; slug: string; title: string; sub: string; cover: string | null; id?: number };

export function MangaSearch({ onPick, seriesOnly = false }: { onPick: (m: MangaPick) => void; seriesOnly?: boolean }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<MangaPick[] | null>(null);
  useEffect(() => {
    if (q.trim().length < 2) { setList(null); return; }
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = (await (await fetch(`/api/ara/oneri?q=${encodeURIComponent(q.trim())}`, { signal: ctl.signal })).json()) as SearchSuggestion;
        setList([
          ...r.series.map((s): MangaPick => ({ kind: "seri", slug: s.slug, title: s.title, sub: `${s.publisher} · ${s.volumes} cilt`, cover: s.coverUrl })),
          ...(seriesOnly ? [] : r.volumes.map((v): MangaPick => ({ kind: "manga", slug: v.slug, title: `${v.title} ${v.label ?? (v.number ? `${v.number}. Cilt` : "")}`.trim(), sub: "Cilt", cover: null }))),
        ]);
      } catch { if (!ctl.signal.aborted) setList([]); }
    }, 220);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [q, seriesOnly]);
  return (
    <div className="space-y-2">
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Seri ya da cilt ara…" aria-label="Manga ara" className="ch-search" />
      <ul className="ch-mlist">
        {list?.map((m) => (
          <li key={`${m.kind}-${m.slug}`}>
            <button type="button" onClick={() => onPick(m)}>
              <span className="ch-mini"><Mini cover={m.cover} w={36} h={52} /></span>
              <span className="min-w-0"><b>{m.title}</b><small>{m.sub}</small></span>
            </button>
          </li>
        ))}
        {list && !list.length && <li className="ch-none">Bulunamadı.</li>}
      </ul>
    </div>
  );
}

/* ---------- Anket ---------- */

export function PollForm({ onSend }: { onSend: (q: string, o: string[]) => void }) {
  const [q, setQ] = useState("");
  const [o, setO] = useState(["", ""]);
  const opts = o.map((x) => x.trim()).filter(Boolean);
  const ready = q.trim().length >= 3 && new Set(opts).size >= 2;
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (ready) onSend(q.trim(), opts); }}>
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} maxLength={CHAT.pollText} placeholder="Soru: Sıradaki serim hangisi olsun?" aria-label="Anket sorusu" className="ch-search font-bold" />
      {o.map((v, i) => (
        <input key={i} value={v} maxLength={CHAT.pollOption} placeholder={`${i + 1}. seçenek`} aria-label={`${i + 1}. seçenek`} className="ch-search"
          onChange={(e) => {
            const next = o.map((x, k) => (k === i ? e.target.value : x));
            // Son kutu dolunca yenisi kendiliğinden açılır.
            if (i === o.length - 1 && e.target.value && o.length < CHAT.pollOptions) next.push("");
            setO(next);
          }} />
      ))}
      <button type="submit" disabled={!ready} className="btn-primary w-full text-sm disabled:opacity-50">Anketi gönder</button>
    </form>
  );
}
