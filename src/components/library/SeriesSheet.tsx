"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { MineOp, SeriesVolume } from "@/lib/mine";
import type { PersonalShelfItem } from "@/lib/shelf";
import { formatPrice, volumeShort } from "@/lib/text";
import { Cover } from "../Cover";
import { sendOp } from "./api";

type Mode = "read" | "own" | "wish";
const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "read", label: "Okudum", hint: "Okuduğun ciltlere dokun" },
  { id: "own", label: "Rafımda", hint: "Sende olan ciltlere dokun" },
  { id: "wish", label: "İstiyorum", hint: "Almak istediğin ciltlere dokun" },
];

/** Dokunuşun bir cildin durumuna etkisi (sunucudaki applyOp ile aynı kurallar). */
export function tapVolume(v: SeriesVolume, mode: Mode): SeriesVolume {
  if (mode === "read") return v.read ? { ...v, read: false } : { ...v, read: true, owned: true, wish: false };
  if (mode === "own") return v.owned ? { ...v, owned: false, read: false, paid: null } : { ...v, owned: true, wish: false };
  return v.owned ? v : { ...v, wish: !v.wish };
}

/**
 * Kitaplıkta bir seriye dokununca açılan panel (telefonda alttan, masaüstünde sağdan).
 * Ciltler tek dokunuşla okundu / rafta / istek olarak işaretlenir; seri sayfasına gitmek gerekmez.
 */
export function SeriesSheet({
  item,
  rating,
  pinned,
  canPin,
  onPin,
  onNotebook,
  onRated,
  onClose,
}: {
  item: PersonalShelfItem;
  rating: number | null;
  pinned: boolean;
  canPin: boolean;
  onPin: () => void;
  onNotebook: () => void;
  onRated: (rating: number | null) => void;
  /** changed: raf verisi değişti, sayfa yenilenmeli */
  onClose: (changed: boolean) => void;
}) {
  const [vols, setVols] = useState<SeriesVolume[] | null>(null);
  const [mode, setMode] = useState<Mode>("read");
  const [err, setErr] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const changed = useRef(false);
  const pending = useRef<Promise<unknown>>(Promise.resolve());
  const boxRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  const load = useCallback(async () => {
    const r = await fetch(`/api/ben/seri?id=${item.id}`).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { volumes?: SeriesVolume[]; error?: string } | null;
    if (j?.volumes) setVols(j.volumes);
    else setErr(j?.error ?? "Ciltler yüklenemedi. Bağlantını kontrol et.");
  }, [item.id]);
  useEffect(() => void load(), [load]);

  const close = useCallback(async () => {
    setClosing(true);
    // Son dokunuşların kaydı bitmeden raf yenilenmesin.
    await Promise.all([pending.current, new Promise((r) => setTimeout(r, 190))]);
    closeRef.current(changed.current);
  }, []);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    boxRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return void close();
      if (e.key !== "Tab" || !boxRef.current) return;
      const f = [...boxRef.current.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), input, select")];
      if (!f.length) return;
      const at = document.activeElement;
      if (e.shiftKey && (at === f[0] || at === boxRef.current)) (e.preventDefault(), f.at(-1)!.focus());
      else if (!e.shiftKey && at === f.at(-1)) (e.preventDefault(), f[0].focus());
    };
    addEventListener("keydown", onKey);
    return () => {
      root.style.overflow = overflow;
      removeEventListener("keydown", onKey);
      before?.focus({ preventScroll: true });
    };
  }, [close]);

  /** Değişiklik hemen görünür; sunucu kabul etmezse ciltler sunucudaki hâline döner. */
  const run = (op: MineOp, next: SeriesVolume[]) => {
    setErr(null);
    setVols(next);
    changed.current = true;
    // İşlemler sırayla gider: hızlı dokunuşlarda son durum her zaman son dokunuştur.
    const p = pending.current.then(async () => {
      const e = await sendOp(op);
      if (e) {
        setErr(e);
        await load();
      }
      return e;
    });
    pending.current = p;
    return p;
  };

  const tap = (v: SeriesVolume) => {
    if (!vols) return;
    const n = tapVolume(v, mode);
    if (n === v) return;
    const on = mode === "read" ? n.read : mode === "own" ? n.owned : n.wish;
    void run({ op: mode, volumeId: v.id, on }, vols.map((x) => (x.id === v.id ? n : x)));
  };

  const own = vols?.filter((v) => v.owned) ?? [];
  const read = own.filter((v) => v.read);
  const missing = vols?.filter((v) => !v.owned) ?? [];
  const missingPriced = missing.filter((v) => v.price !== null);
  const unwished = missing.filter((v) => !v.wish);
  const total = vols?.length ?? item.totalVolumes;
  const ownN = vols ? own.length : item.volumes;
  const readN = vols ? read.length : item.readCount;

  const rate = async (n: number) => {
    const next = rating === n ? null : n;
    onRated(next);
    const e = await sendOp({ op: "rate", seriesId: item.id, rating: next });
    if (e) {
      setErr(e);
      onRated(rating);
    }
  };

  const remove = async () => {
    setBusy(true);
    const e = await sendOp({ op: "disownSeries", seriesId: item.id });
    setBusy(false);
    if (e) return setErr(e);
    changed.current = true;
    void close();
  };

  return createPortal(
    <div className={`sheet-back ${closing ? "sheet-out" : ""}`} onClick={() => void close()}>
      <aside
        ref={boxRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`${item.title}: ciltlerim`}
        className="sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex gap-4 p-5 pb-4">
          <div className="mag-cv w-20 shrink-0 self-start">
            <Cover title={item.name} url={item.coverUrl} fillContainer sizes="80px" small eager />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl leading-tight">{item.title}</h2>
            <p className="mt-0.5 truncate text-xs font-semibold text-muted">{[item.author, item.publisher].filter(Boolean).join(" · ")}</p>
            <div className="mt-2 -ml-1.5 flex" role="group" aria-label="Puanın">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" onClick={() => void rate(n)} aria-label={`${n} yıldız`} aria-pressed={(rating ?? 0) >= n} className="star-btn">
                  <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
                    <path d="m12 3 2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.9 6.4 20l1.3-6.2L3 9.5l6.3-.7z" />
                  </svg>
                </button>
              ))}
            </div>
          </div>
          <button type="button" onClick={() => void close()} className="mag-ico self-start" aria-label="Kapat">
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-5">
          <div className="grid grid-cols-2 gap-4">
            <Meter label="Rafında" n={ownN} of={total} />
            <Meter label="Okundu" n={readN} of={ownN} accent />
          </div>

          <div className="seg mt-5" role="group" aria-label="Dokununca ne işaretlensin?">
            {MODES.map((m) => (
              <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>{m.label}</button>
            ))}
          </div>
          <p className="mt-2 text-xs font-semibold text-muted">{MODES.find((m) => m.id === mode)!.hint}</p>
          {err && <p role="alert" className="mt-2 text-sm font-bold text-price">{err}</p>}

          <ul className="vol-grid mt-3">
            {vols
              ? vols.map((v) => (
                  <li key={v.id}>
                    <button
                      type="button"
                      onClick={() => tap(v)}
                      disabled={mode === "wish" && v.owned}
                      aria-pressed={mode === "read" ? v.read : mode === "own" ? v.owned : v.wish}
                      aria-label={`${volumeShort(v.number, v.label)}: ${v.read ? "okundu" : v.owned ? "rafında" : v.wish ? "istek listende" : "rafında yok"}`}
                      title={!v.owned && v.price !== null ? `${volumeShort(v.number, v.label)} · ${formatPrice(v.price)} · ${v.store}` : volumeShort(v.number, v.label)}
                      className={`vol ${v.read ? "vol-read" : v.owned ? "vol-own" : v.wish ? "vol-wish" : ""}`}
                    >
                      <b>{v.number || "Tek"}</b>
                      <VolMark v={v} />
                    </button>
                  </li>
                ))
              : !err && Array.from({ length: Math.min(24, Math.max(1, item.totalVolumes)) }, (_, i) => <li key={i} className="vol vol-ghost" />)}
          </ul>

          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-bold text-muted" aria-hidden>
            <li className="flex items-center gap-1.5"><i className="vol-key vol-read" />Okundu</li>
            <li className="flex items-center gap-1.5"><i className="vol-key vol-own" />Rafında</li>
            <li className="flex items-center gap-1.5"><i className="vol-key vol-wish" />İstek listende</li>
            <li className="flex items-center gap-1.5"><i className="vol-key" />Yok</li>
          </ul>

          {vols && own.length > 1 && (
            <ReadTo
              own={own}
              readCount={read.length}
              onPick={(upTo) => void run({ op: "readSeries", seriesId: item.id, upTo }, vols.map((v) => (v.owned ? { ...v, read: v.number <= upTo } : v)))}
            />
          )}

          {vols && own.length > 0 && (
            <PaidPrice own={own} onSave={(v, price) => run({ op: "paid", volumeId: v.id, price }, vols.map((x) => (x.id === v.id ? { ...x, paid: price } : x)))} />
          )}

          {vols && missing.length > 0 && (
            <div className="mt-5 rounded-2xl bg-bg p-4">
              <p className="text-sm font-extrabold">{missing.length} cildin eksik</p>
              <p className="mt-0.5 text-xs font-semibold text-muted">
                {missingPriced.length
                  ? `Stoktaki ${missingPriced.length} cildin en ucuz toplamı ${formatPrice(missingPriced.reduce((a, v) => a + v.price!, 0))}`
                  : "Eksik ciltler şu an stokta yok"}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!unwished.length}
                  onClick={() => void run({ op: "wishMissing", seriesId: item.id }, vols.map((v) => (v.owned ? v : { ...v, wish: true })))}
                  className="glass-btn text-xs"
                >
                  {unwished.length ? "Hepsini istek listeme ekle" : "Hepsi istek listende"}
                </button>
                <Link href={`/seri/${item.slug}`} className="btn-primary text-xs">En ucuza tamamla</Link>
              </div>
            </div>
          )}

          <div className="mt-5 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => void close().then(onNotebook)} className="glass-btn text-xs">Not defteri</button>
            <Link href={`/seri/${item.slug}`} className="glass-btn text-xs">Seri sayfası</Link>
            <button type="button" onClick={onPin} disabled={!pinned && !canPin} aria-pressed={pinned} className={`glass-btn text-xs ${pinned ? "glass-btn-active" : ""}`}>
              {pinned ? "Vitrinden indir" : canPin ? "Vitrine koy" : "Vitrin dolu"}
            </button>
            {!confirming && (
              <button type="button" onClick={() => setConfirming(true)} className="glass-btn glass-btn-danger text-xs">Raftan kaldır</button>
            )}
          </div>
          {confirming && (
            <div className="mt-2 rounded-2xl bg-(--mag-pk-bg) p-4 text-(--mag-pk-ink)" role="alert">
              <p className="text-sm font-bold">{ownN} cilt ve okuma işaretleri rafından silinsin mi? Not defterin durur.</p>
              <div className="mt-3 flex gap-2">
                <button type="button" disabled={busy} onClick={() => void remove()} className="glass-btn glass-btn-danger text-xs">{busy ? "Kaldırılıyor…" : "Evet, kaldır"}</button>
                <button type="button" onClick={() => setConfirming(false)} className="glass-btn text-xs">Vazgeç</button>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>,
    document.body,
  );
}

function Meter({ label, n, of, accent = false }: { label: string; n: number; of: number; accent?: boolean }) {
  return (
    <div>
      <p className="flex items-baseline justify-between text-xs font-bold text-muted">
        {label}
        <span className="font-display text-base text-ink">{n}<span className="text-xs text-muted"> / {of}</span></span>
      </p>
      <div className={`read-bar mt-1 ${accent ? "" : "read-bar-own"}`}><i style={{ transform: `scaleX(${of ? n / of : 0})` }} /></div>
    </div>
  );
}

function VolMark({ v }: { v: SeriesVolume }) {
  const d = v.read ? "m5 12.5 4.5 4.5L19 7.5" : v.owned ? "M6 4h4v16H6zM13 4h4v16h-4z" : v.wish ? "M12 20S4 15 4 9.2A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 8 2.2C20 15 12 20 12 20z" : "M12 6v12M6 12h12";
  return (
    <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

/** "249,90" gibi yazılan TL tutarını kuruşa çevirir; boş alan null (tutarı sil), geçersiz yazım undefined döner. */
export function parsePaid(text: string): number | null | undefined {
  const t = text.trim().replace(",", ".");
  if (!t) return null;
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(t)) return undefined;
  const k = Math.round(Number(t) * 100);
  return k <= 10_000_000 ? k : undefined;
}
const paidText = (k: number | null) => (k === null ? "" : String(k / 100).replace(".", ","));

/** Ciltlere ödenen tutar: yıl özetindeki harcama, girilen ciltlerde tahmin yerine bunu kullanır. */
function PaidPrice({ own, onSave }: { own: SeriesVolume[]; onSave: (v: SeriesVolume, price: number | null) => Promise<string | null> }) {
  const [id, setId] = useState(own[0].id);
  const v = own.find((x) => x.id === id) ?? own[0];
  const [text, setText] = useState(paidText(v.paid));
  const [msg, setMsg] = useState<string | null>(null);
  const paid = own.filter((x) => x.paid !== null);
  const pick = (next: SeriesVolume) => {
    setId(next.id);
    setText(paidText(next.paid));
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = parsePaid(text);
    if (price === undefined) return setMsg("Tutarı 249,90 biçiminde yaz.");
    setMsg(null);
    if ((await onSave(v, price)) === null) setMsg(`${volumeShort(v.number, v.label)} ${price === null ? "tutarı silindi" : "kaydedildi"}.`);
  };
  return (
    <form onSubmit={(e) => void save(e)} className="mt-5 rounded-2xl bg-bg p-4">
      <p className="text-sm font-extrabold">Ne kadar ödedin?</p>
      <p className="mt-0.5 text-xs font-semibold text-muted">
        {paid.length
          ? `${paid.length} ciltte girdiğin toplam ${formatPrice(paid.reduce((a, x) => a + x.paid!, 0))}`
          : "Girersen yıl özetinde tahmin yerine gerçek harcaman görünür. Yalnızca sen görürsün."}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <select aria-label="Cilt" value={v.id} onChange={(e) => { setMsg(null); pick(own.find((x) => x.id === Number(e.target.value))!); }} className="mag-input min-w-0 flex-1 text-sm">
          {own.map((x) => <option key={x.id} value={x.id}>{volumeShort(x.number, x.label)}{x.paid !== null ? ` · ${formatPrice(x.paid)}` : ""}</option>)}
        </select>
        <input aria-label="Ödediğin tutar (TL)" inputMode="decimal" placeholder="TL" value={text} onChange={(e) => setText(e.target.value)} maxLength={9} className="mag-input w-24 text-sm" />
        <button type="submit" className="glass-btn text-xs">Kaydet</button>
      </div>
      {msg && <p role="status" className="mt-2 text-xs font-bold">{msg}</p>}
    </form>
  );
}

/** "Kaçıncı cilde geldin?" sürgüsü: bırakınca o cilde kadar okundu, sonrası okunmadı sayılır. */
function ReadTo({ own, readCount, onPick }: { own: SeriesVolume[]; readCount: number; onPick: (upTo: number) => void }) {
  const [at, setAt] = useState(readCount);
  useEffect(() => setAt(readCount), [readCount]);
  const commit = () => {
    if (at !== readCount) onPick(at === 0 ? -1 : own[at - 1].number);
  };
  return (
    <div className="mt-5">
      <label className="block">
        <span className="flex items-baseline justify-between text-sm font-extrabold">
          Nerede kaldın?
          <span className="font-display text-base font-normal">{at === 0 ? "Başlamadım" : volumeShort(own[Math.min(at, own.length) - 1].number, own[Math.min(at, own.length) - 1].label)}</span>
        </span>
        <input
          type="range"
          min={0}
          max={own.length}
          value={at}
          onChange={(e) => setAt(Number(e.target.value))}
          onPointerUp={commit}
          onKeyUp={commit}
          onBlur={commit}
          className="shelf-range mt-1 w-full"
        />
      </label>
      {readCount < own.length && (
        <button type="button" onClick={() => onPick(own.at(-1)!.number)} className="glass-btn text-xs">Hepsini okudum</button>
      )}
    </div>
  );
}
