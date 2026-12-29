"use client";
import { BookOpen, ChartColumn, Check, EyeOff, ImagePlus, Keyboard, Pencil, Plus, Reply, SendHorizontal, Smile, X } from "lucide-react";
import dynamic from "next/dynamic";
import { flushSync } from "react-dom";
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Avatar } from "@/components/community/Avatar";
import { CHAT, looksSpoiler, snippet, type ChatMsg, type Media, type MediaInput } from "@/lib/chat-shared";
import type { MangaPick, PickTab } from "./Pickers";
import { Overlay } from "./Overlay";

const Panel = dynamic(() => import("./Pickers").then((m) => m.PickerPanel), { ssr: false, loading: () => <div className="ch-panel ch-skel" /> });
const MangaSearch = dynamic(() => import("./Pickers").then((m) => m.MangaSearch), { ssr: false });
const PollForm = dynamic(() => import("./Pickers").then((m) => m.PollForm), { ssr: false });

export type Draft = { body: string; spoiler: string; reply: ChatMsg | null; input: MediaInput[]; media: Media[] };
export type ComposerRef = { focus: () => void; mention: (h: string) => void; insert: (s: string) => void; addFiles: (f: File[]) => void };
type Person = { handle: string };
type Up = { key: string; url: string; name?: string; w: number; h: number; err?: string };

/** Kısa rastgele kimlik (http'de de çalışır). */
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
const coarse = () => matchMedia("(pointer: coarse)").matches;

/** Büyük fotoğraf telefonda küçültülür: yükleme hızlanır, kota yenmez. GIF'e dokunulmaz. */
async function shrink(f: File): Promise<Blob> {
  if (f.type === "image/gif" || f.type === "image/webp" || f.size < 900_000) return f;
  try {
    const bmp = await createImageBitmap(f, { imageOrientation: "from-image" });
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return (await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.86))) ?? f;
  } catch { return f; }
}

export function Composer({ ref, room, me, people, maxVolume, reply, edit, placeholder, onSend, onEdit, onCancel, onEditLast, onTyping }: {
  ref: React.Ref<ComposerRef>; room: string; me: string; people: Person[]; maxVolume: number; reply: ChatMsg | null; edit: ChatMsg | null; placeholder: string;
  onSend: (d: Draft) => void; onEdit: (body: string) => void; onCancel: () => void; onEditLast: () => void; onTyping: () => void;
}) {
  const [text, setText] = useState("");
  const [picked, setSpoiler] = useState("");
  // Spoiler gibi duran mesaj kendiliğinden kapatılır; yazan ✕ ile kaldırırsa o mesajda bir daha önerilmez.
  const [noAuto, setNoAuto] = useState(false);
  const auto = !picked && !noAuto && !edit && looksSpoiler(text);
  const spoiler = picked || (auto ? "genel" : "");
  const [ups, setUps] = useState<Up[]>([]);
  const [manga, setManga] = useState<MangaPick | null>(null);
  const [panel, setPanel] = useState<PickTab | null>(null);
  const [last, setLast] = useState<PickTab>("emoji");
  const [more, setMore] = useState(false);
  const [dlg, setDlg] = useState<"manga" | "anket" | null>(null);
  const [sug, setSug] = useState<{ from: number; list: string[]; at: number } | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const typed = useRef(0);
  const count = useRef(0);
  useEffect(() => { count.current = ups.length; }, [ups]);
  const sugFor = useRef("");
  const draftKey = `taslak:${room}`;

  // Yarım kalan mesaj oda değişse de kaybolmaz.
  useEffect(() => { try { setText(sessionStorage.getItem(draftKey) ?? ""); } catch { /* gizli pencere */ } }, [draftKey]);
  useEffect(() => { if (!edit) try { if (text) sessionStorage.setItem(draftKey, text); else sessionStorage.removeItem(draftKey); } catch { /* gizli pencere */ } }, [text, draftKey, edit]);
  // Düzenleme açılınca kutuya eski metin gelir, bitince taslağa dönülür.
  const saved = useRef("");
  const editId = edit?.id ?? null;
  useEffect(() => {
    if (!editId) return;
    saved.current = area.current?.value ?? "";
    setText(edit!.body);
    area.current?.focus();
    return () => setText(saved.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId]);
  const replyId = reply?.id;
  useEffect(() => { if (replyId) area.current?.focus(); }, [replyId]);
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);
  useEffect(() => {
    if (!panel && !more) return;
    const off = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) { setPanel(null); setMore(false); } };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setPanel(null); setMore(false); } };
    addEventListener("pointerdown", off);
    addEventListener("keydown", esc);
    return () => { removeEventListener("pointerdown", off); removeEventListener("keydown", esc); };
  }, [panel, more]);

  const insert = useCallback((s: string, from?: number) => {
    const el = area.current;
    if (!el) return;
    const a = from ?? el.selectionStart ?? el.value.length, b = el.selectionEnd ?? a;
    const next = (el.value.slice(0, a) + s + el.value.slice(b)).slice(0, CHAT.body);
    // Hemen çizilir: imleç yerine oturmadan yazılan ilk harf başka yere kaçmasın.
    flushSync(() => setText(next));
    el.setSelectionRange(a + s.length, a + s.length);
  }, []);

  const addFiles = useCallback((files: File[]) => {
    const pics = files.filter((f) => f.type.startsWith("image/"));
    if (!pics.length) return;
    setManga(null);
    const add = pics.slice(0, Math.max(0, CHAT.images - count.current)).map((f): Up & { f: File } => ({ key: newId(), url: URL.createObjectURL(f), w: 0, h: 0, f }));
    count.current += add.length;
    setUps((cur) => [...cur, ...add]);
    for (const u of add) void (async () => {
      const set = (p: Partial<Up>) => setUps((l) => l.map((x) => (x.key === u.key ? { ...x, ...p } : x)));
      try {
        const blob = await shrink(u.f);
        if (blob.size > CHAT.uploadMb * 1024 * 1024) return set({ err: `${CHAT.uploadMb} MB sınırını aşıyor` });
        const form = new FormData();
        form.set("file", new File([blob], "gorsel", { type: blob.type }));
        const r = await fetch("/api/sohbet/gorsel", { method: "POST", body: form });
        const d = (await r.json().catch(() => ({}))) as { name?: string; w?: number; h?: number; error?: string };
        if (!r.ok || !d.name) return set({ err: d.error ?? "Yüklenemedi" });
        set({ name: d.name, w: d.w, h: d.h });
      } catch { set({ err: "Bağlantı koptu" }); }
    })();
  }, []);

  useImperativeHandle(ref, () => ({
    focus: () => area.current?.focus(),
    insert: (s) => { insert(s); area.current?.focus(); },
    mention: (h) => { const v = area.current?.value ?? ""; insert(`${v && !/\s$/.test(v) ? " " : ""}@${h} `, v.length); area.current?.focus(); },
    addFiles,
  }), [insert, addFiles]);

  const drop = (k: string) => setUps((l) => l.filter((x) => { if (x.key === k) URL.revokeObjectURL(x.url); return x.key !== k; }));
  const okUps = ups.filter((u) => u.name);
  const busy = ups.some((u) => !u.name && !u.err);
  const can = !busy && (Boolean(text.trim()) || okUps.length > 0 || manga !== null || Boolean(edit?.media.length));

  const finish = (d: Omit<Draft, "reply" | "spoiler">, keepText = false) => {
    onSend({ ...d, reply, spoiler: d.body ? spoiler : picked });
    if (!keepText) setText("");
    ups.forEach((u) => URL.revokeObjectURL(u.url));
    setUps([]);
    setManga(null);
    setSpoiler("");
    if (!keepText) setNoAuto(false);
    setSug(null);
    typed.current = 0;
  };
  const submit = () => {
    if (!can) return;
    if (edit) { onEdit(text.trim()); return; }
    finish({
      body: text.trim(),
      input: manga ? [{ t: "manga", kind: manga.kind, slug: manga.slug }] : okUps.map((u) => ({ t: "img", name: u.name! })),
      media: manga ? [{ t: "manga", href: `/${manga.kind}/${manga.slug}`, title: manga.title, sub: manga.sub, cover: manga.cover }] : okUps.map((u) => ({ t: "img", name: u.name!, w: u.w, h: u.h })),
    });
    if (coarse()) area.current?.focus();
  };

  /* "@" kişi, ":" emoji önerisi */
  const suggest = async (v: string, caret: number) => {
    const m = /(^|[\s(])([@:])([\p{L}0-9._-]{0,24})$/u.exec(v.slice(0, caret));
    const tag = m ? m[2] + m[3].toLocaleLowerCase("tr") : "";
    sugFor.current = tag;
    if (!m || (m[2] === ":" && m[3].length < 2)) return setSug(null);
    const from = caret - m[3].length - 1;
    if (m[2] === ":") {
      const { EMOJI } = await import("./emoji-data");
      const t = m[3].toLocaleLowerCase("tr");
      const list = [...new Set(EMOJI.flatMap((g) => g.items.filter((x) => x.k.split(" ").some((w) => w.startsWith(t))).map((x) => x.e)))].slice(0, 8);
      if (sugFor.current === tag) setSug(list.length ? { from, list, at: 0 } : null);
      return;
    }
    const t = m[3].toLowerCase();
    const near = people.map((p) => p.handle).filter((h) => h !== me && h.startsWith(t)).slice(0, 6);
    // Ad zaten tam yazılmışsa öneri açık kalıp Enter'ı yutmasın.
    const done = (l: string[]) => !l.length || (l.length === 1 && l[0] === t);
    setSug(!done(near) ? { from, list: near.map((h) => `@${h}`), at: 0 } : null);
    if (!t) return;
    const r = await fetch(`/api/sohbet/kisi?q=${encodeURIComponent(t)}`).then((x) => x.json() as Promise<{ people: Person[] }>).catch(() => ({ people: [] }));
    if (sugFor.current !== tag) return;
    const names = [...new Set([...near, ...r.people.map((p) => p.handle)])].slice(0, 7);
    const all = names.map((h) => `@${h}`);
    setSug((s) => (!done(names) ? { from, list: all, at: s ? Math.min(s.at, all.length - 1) : 0 } : null));
  };
  const accept = (s: string) => { if (sug) insert(s.startsWith("@") ? `${s} ` : s, sug.from); setSug(null); area.current?.focus(); };

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (sug) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setSug({ ...sug, at: (sug.at + (e.key === "ArrowDown" ? 1 : sug.list.length - 1)) % sug.list.length }); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); accept(sug.list[sug.at]); return; }
      if (e.key === "Escape") { e.stopPropagation(); setSug(null); return; }
    }
    // Bilgisayarda Enter gönderir; telefonda yeni satır açar (gönder düğmesi yanda).
    if (e.key === "Enter" && !e.shiftKey && (!coarse() || e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); return; }
    if (e.key === "Escape" && (reply || edit)) { onCancel(); return; }
    if (e.key === "ArrowUp" && !text && !edit) { e.preventDefault(); onEditLast(); }
  };

  const quote = edit ?? reply;
  return (
    <div className="ch-comp" ref={box}>
      {sug && (
        <ul className="ch-sug" role="listbox" aria-label="Öneriler">
          {sug.list.map((s, i) => (
            <li key={s} role="option" aria-selected={i === sug.at}>
              <button type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => accept(s)}>{s.startsWith("@") && <Avatar handle={s.slice(1)} size="sm" />}{s}</button>
            </li>
          ))}
        </ul>
      )}
      {quote && (
        <div className="ch-reply">
          <span className="min-w-0"><b>{edit ? <><Pencil /> Mesajı düzenliyorsun</> : <><Reply /> {quote.mine ? "Kendine" : `@${quote.handle}`} cevap</>}</b><small>{snippet(quote.body, quote.media, quote.mine ? null : quote.sp)}</small></span>
          <button type="button" className="ch-ic" onClick={onCancel} aria-label="Vazgeç"><X /></button>
        </div>
      )}
      {(ups.length > 0 || manga || spoiler) && !edit && (
        <div className="ch-atts">
          {ups.map((u) => (
            <span key={u.key} className={`ch-up ${u.name ? "" : u.err ? "ch-up-err" : "ch-up-busy"}`} title={u.err}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u.url} alt="Eklenen görsel" />
              {u.err && <em>{u.err}</em>}
              <button type="button" onClick={() => drop(u.key)} aria-label="Görseli çıkar"><X /></button>
            </span>
          ))}
          {manga && <span className="ch-tag"><BookOpen /> {manga.title}<button type="button" onClick={() => setManga(null)} aria-label="Manga kartını çıkar"><X /></button></span>}
          {spoiler && (
            <span className="ch-tag"><EyeOff />
              <select value={spoiler} onChange={(e) => setSpoiler(e.target.value)} aria-label="Spoiler düzeyi">
                <option value="genel">{auto ? "Spoiler algılandı" : "Spoiler: kapalı gönder"}</option>
                {Array.from({ length: Math.min(maxVolume, 150) }, (_, i) => <option key={i} value={i + 1}>{i + 1}. cilde kadar spoiler</option>)}
              </select>
              <button type="button" onClick={() => { setSpoiler(""); setNoAuto(true); }} aria-label="Spoiler işaretini kaldır"><X /></button>
            </span>
          )}
        </div>
      )}
      <form className="ch-bar" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {!edit && <button type="button" className="ch-ic ch-plus" aria-expanded={more} aria-label="Ekle: fotoğraf, manga, anket, spoiler" onClick={() => { setMore((v) => !v); setPanel(null); }}><Plus /></button>}
        <label className="ch-field">
          <span className="sr-only">Mesajın</span>
          <textarea
            ref={area} rows={1} value={text} maxLength={CHAT.body} placeholder={placeholder} enterKeyHint="enter"
            onChange={(e) => {
              setText(e.target.value);
              void suggest(e.target.value, e.target.selectionStart);
              if (e.target.value && !edit && Date.now() - typed.current > 2500) { typed.current = Date.now(); onTyping(); }
            }}
            onKeyDown={onKey}
            onPaste={(e) => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); addFiles(f); } }}
            onFocus={() => { if (coarse()) setPanel(null); }}
            onBlur={() => setSug(null)}
          />
          {!edit && <button type="button" className="ch-ic ch-gifbtn" onClick={() => { setPanel(panel === "gif" ? null : "gif"); setLast("gif"); setMore(false); }} aria-label="GIF gönder">GIF</button>}
          <button type="button" className="ch-ic" aria-expanded={panel !== null} onClick={() => { setPanel(panel ? null : last); setMore(false); if (coarse()) area.current?.blur(); }} aria-label="Emoji, GIF ve çıkartmalar">{panel ? <Keyboard /> : <Smile />}</button>
        </label>
        <button type="submit" className="ch-send" disabled={!can} aria-label={edit ? "Kaydet" : "Gönder"}>
          {edit ? <Check /> : <SendHorizontal />}
        </button>
      </form>
      {more && (
        <div className="ch-more" role="menu">
          <button type="button" role="menuitem" onClick={() => { setMore(false); file.current?.click(); }}><i><ImagePlus /></i>Fotoğraf / GIF</button>
          <button type="button" role="menuitem" onClick={() => { setMore(false); setDlg("manga"); }}><i><BookOpen /></i>Manga kartı</button>
          <button type="button" role="menuitem" onClick={() => { setMore(false); setDlg("anket"); }}><i><ChartColumn /></i>Anket</button>
          <button type="button" role="menuitem" onClick={() => { setMore(false); setSpoiler("genel"); area.current?.focus(); }}><i><EyeOff /></i>Spoiler</button>
        </div>
      )}
      {panel && (
        <Panel
          tab={panel} setTab={(t) => { setPanel(t); setLast(t); }}
          onEmoji={(e) => insert(e)}
          onText={(s) => insert(s)}
          onGif={(g) => { finish({ body: "", input: [{ t: "gif", id: g.id, from: g.from }], media: [{ t: "gif", id: g.id, w: g.w, h: g.h, from: g.from }] }, true); setPanel(null); }}
          onSticker={(id) => { finish({ body: "", input: [{ t: "stk", id }], media: [{ t: "stk", id }] }, true); setPanel(null); }}
        />
      )}
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
      {dlg === "manga" && <Overlay title="Manga kartı ekle" onClose={() => setDlg(null)}><MangaSearch onPick={(m) => { setManga(m); setUps([]); setDlg(null); }} /></Overlay>}
      {dlg === "anket" && <Overlay title="Anket aç" onClose={() => setDlg(null)}><PollForm onSend={(q, o) => { finish({ body: "", input: [{ t: "anket", q, o }], media: [{ t: "anket", q, o }] }, true); setDlg(null); }} /></Overlay>}
    </div>
  );
}
