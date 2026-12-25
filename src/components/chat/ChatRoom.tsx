"use client";
import { ArrowDown, AtSign, Bell, BellOff, BookOpen, ChevronLeft, Copy, Ellipsis, Eye, EyeOff, Flag, ImagePlus, Link2, Lock, LockOpen, MessagesSquare, Pencil, Pin, PinOff, Plus, Reply, Scale, ScrollText, Trash2, Users, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { reportContent, threadFlagsAction } from "@/app/topluluk/actions";
import { Avatar } from "@/components/community/Avatar";
import { CannotPost } from "@/components/community/CommunityForms";
import {
  QUICK, SITE_NAME, clock, dayKey, dayLabel, imgUrl, jumbo, mergeMsgs, plain, sameGroup, type ChatMsg, type MediaInput, type MsgPage,
} from "@/lib/chat-shared";
import { REPORT_REASONS } from "@/lib/community-shared";
import { Composer, newId, type ComposerRef, type Draft } from "./Composer";
import { Message, type OnAct } from "./Message";
import { Overlay, burst } from "./Overlay";
import { EmojiGrid, rememberEmoji } from "./Pickers";
import { ROOMS_CHANGED, RoomFace, useShell } from "./ChatShell";

export type RoomInfo = {
  id: number | null; title: string; sub: string | null; icon: string | null; cover: string | null; kind: string;
  intro: { by: string | null; text: string | null; at: number } | null;
  link: { href: string; label: string } | null; pinned: boolean; locked: boolean; hidden: boolean;
};
type Props = {
  room: string; info: RoomInfo; initial: MsgPage; me: { handle: string | null; admin: boolean } | null; problem: string | null; back: string;
  readUpTo: number; maxVolume: number; lastRead: number | null; muted: boolean; people: { handle: string; pub: boolean }[]; now: number; embed?: boolean;
};
type Pending = { m: ChatMsg; input: MediaInput[]; spoiler: string; replyTo: number | null; nonce: string; state: "gidiyor" | "hata" };
type Menu = { m: ChatMsg; at: { x: number; y: number } | null; view: "menu" | "emoji" | "sil" | "sikayet" };

const call = async (url: string, method: string, body?: unknown): Promise<{ error?: string; id?: number; items?: ChatMsg[] }> => {
  try {
    const r = await fetch(url, { method, headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const d = (await r.json().catch(() => ({}))) as { error?: string; id?: number; items?: ChatMsg[] };
    return r.ok ? { ...d, error: undefined } : { error: d.error ?? "Bir şeyler ters gitti, tekrar dene." };
  } catch { return { error: "Bağlantı yok. İnternetini kontrol et." }; }
};

export function ChatRoom(p: Props) {
  const { room, info, me, embed = false } = p;
  const api = `/api/sohbet/oda/${room}`;
  const canPost = !p.problem && Boolean(me?.handle);
  const shell = useShell();
  const router = useRouter();

  const [msgs, setMsgs] = useState(p.initial.items);
  const [more, setMore] = useState(p.initial.more);
  const [pend, setPend] = useState<Pending[]>([]);
  const [locked, setLocked] = useState(info.locked);
  const [reply, setReply] = useState<ChatMsg | null>(null);
  const [edit, setEdit] = useState<ChatMsg | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [zoom, setZoom] = useState<{ m: ChatMsg; i: number } | null>(null);
  const [here, setHere] = useState<{ n: number; people: string[] }>({ n: 0, people: [] });
  const [typers, setTypers] = useState<Record<string, number>>({});
  const [away, setAway] = useState(false);
  const [fresh, setFresh] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [panel, setPanel] = useState<"kisi" | "ayar" | null>(null);
  const [muted, setMuted] = useState(p.muted);
  const [drag, setDrag] = useState(false);
  const [born, setBorn] = useState<ReadonlySet<number>>(new Set());
  const [now, setNow] = useState(p.now);
  const [unreadFrom] = useState(() => (p.lastRead === null ? null : p.initial.items.find((m) => m.id > p.lastRead! && !m.mine && !m.del)?.id ?? null));

  const root = useRef<HTMLElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const comp = useRef<ComposerRef>(null);
  const cursor = useRef(p.initial.cursor);
  const list = useRef(msgs);
  const pendList = useRef(pend);
  const height = useRef(0);
  const lastId = useRef(msgs.at(-1)?.id ?? 0);
  const jump = useRef(0);
  const loading = useRef(false);
  const polling = useRef(false);
  const again = useRef(false);
  const readSent = useRef(p.lastRead ?? 0);
  useEffect(() => { list.current = msgs; pendList.current = pend; });

  const say = useCallback((s: string) => setToast(s), []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3200); return () => clearTimeout(t); }, [toast]);

  const bottom = () => (scroll.current?.scrollTop ?? 0) > -80;
  const toEnd = () => scroll.current?.scrollTo({ top: 0, behavior: (scroll.current.scrollTop ?? 0) > -2500 ? "smooth" : "instant" });

  const markRead = useCallback(() => {
    const id = list.current.at(-1)?.id ?? 0;
    if (!info.id || !me || document.hidden || !bottom() || id <= readSent.current) return;
    readSent.current = id;
    void call(`${api}/durum`, "POST", { okundu: id }).then(() => dispatchEvent(new Event(ROOMS_CHANGED)));
  }, [api, info.id, me]);

  /* ---------- Yenileri çek ---------- */
  const take = useCallback((items: ChatMsg[]) => {
    const known = list.current.at(-1)?.id ?? 0;
    const floor = list.current[0]?.id ?? 0;
    const news = items.filter((m) => m.id > known);
    // Henüz yüklenmemiş eski mesajlardaki değişiklik listede boşluk yaratmasın.
    setMsgs((l) => mergeMsgs(l, items.filter((m) => m.id >= floor)));
    if (!news.length) return;
    setBorn(new Set(news.map((m) => m.id)));
    setNow(Date.now());
    const theirs = news.filter((m) => !m.mine && !m.del);
    if (theirs.length && !bottom()) setFresh((n) => n + theirs.length);
    const j = news.at(-1)!;
    if (jumbo(j.body) === 1 && !j.media.length) burst(root.current, j.body.trim());
    setTypers((t) => (theirs.some((m) => t[m.handle]) ? Object.fromEntries(Object.entries(t).filter(([h]) => !theirs.some((m) => m.handle === h))) : t));
    dispatchEvent(new Event(ROOMS_CHANGED));
  }, []);

  const poll = useCallback(async () => {
    if (polling.current) { again.current = true; return; }
    polling.current = true;
    try {
      do {
        again.current = false;
        const r = await fetch(`${api}?sonra=${cursor.current}`);
        if (r.status === 404) { say("Bu sohbet artık yok."); break; }
        if (!r.ok) break;
        const d = (await r.json()) as MsgPage & { locked: boolean };
        // Çok uzun ara verildiyse fark yerine baştan yükle.
        if (d.more) { const f = (await (await fetch(api)).json()) as MsgPage; setMsgs(f.items); setMore(f.more); cursor.current = f.cursor; break; }
        cursor.current = d.cursor;
        setLocked(d.locked);
        take(d.items);
      } while (again.current);
    } catch { /* bağlantı gelince yeniden denenir */ } finally { polling.current = false; }
  }, [api, say, take]);

  /* ---------- Canlı bağlantı ---------- */
  useEffect(() => {
    let es: EventSource | null = null;
    let off: ReturnType<typeof setTimeout> | undefined;
    const open = () => {
      clearTimeout(off);
      if (es && es.readyState !== EventSource.CLOSED) return;
      es = new EventSource(`${api}/akis`);
      es.addEventListener("degisti", () => void poll());
      es.addEventListener("burada", (e) => setHere(JSON.parse((e as MessageEvent<string>).data)));
      es.addEventListener("yaziyor", (e) => {
        const { handle } = JSON.parse((e as MessageEvent<string>).data) as { handle: string };
        setTypers((t) => ({ ...t, [handle]: Date.now() + 4500 }));
      });
    };
    const shut = () => { es?.close(); es = null; };
    const vis = () => {
      if (document.hidden) { off = setTimeout(shut, 15_000); return; }
      open();
      void poll();
      markRead();
    };
    open();
    addEventListener("visibilitychange", vis);
    addEventListener("online", vis);
    // Canlı bağlantı kurulamasa da (eski ağ, vekil sunucu) sohbet akmaya devam eder.
    const slow = setInterval(() => { if (!document.hidden && (es?.readyState !== EventSource.OPEN || Date.now() % 4 === 0)) { open(); void poll(); } }, 12_000);
    return () => { shut(); clearTimeout(off); clearInterval(slow); removeEventListener("visibilitychange", vis); removeEventListener("online", vis); };
  }, [api, poll, markRead]);

  useEffect(() => {
    if (!Object.keys(typers).length) return;
    const t = setTimeout(() => setTypers((x) => Object.fromEntries(Object.entries(x).filter(([, until]) => until > Date.now()))), 1500);
    return () => clearTimeout(t);
  }, [typers]);

  /* ---------- Kaydırma ---------- */
  // Kap ters akışlıdır (column-reverse): en alt = 0. Yeni mesaj gelince yukarıda okuyanın yeri oynamaz.
  useLayoutEffect(() => {
    const el = scroll.current;
    if (!el) return;
    const h = el.scrollHeight, tail = pend.length ? Infinity : msgs.at(-1)?.id ?? 0;
    if (height.current && tail !== lastId.current && el.scrollTop < -80) el.scrollTop -= h - height.current;
    height.current = h;
    lastId.current = tail;
    if (jump.current) {
      const t = el.querySelector<HTMLElement>(`[data-id="${jump.current}"]`);
      if (t) {
        jump.current = 0;
        t.scrollIntoView({ block: "center" });
        t.classList.remove("ch-flash");
        void t.offsetWidth;
        t.classList.add("ch-flash");
      }
    }
  }, [msgs, pend]);
  useEffect(markRead, [msgs, markRead]);

  const loadOlder = useCallback(async (until?: number) => {
    const first = list.current[0]?.id;
    if (loading.current || !first) return;
    loading.current = true;
    try {
      const d = (await (await fetch(`${api}?once=${first}${until ? `&kadar=${until}` : ""}`)).json()) as MsgPage;
      if (until && !d.items.some((m) => m.id === until)) { jump.current = 0; say("O mesaj artık yok."); }
      setMsgs((l) => mergeMsgs(l, d.items ?? []));
      setMore(d.more);
    } catch { say("Eski mesajlar yüklenemedi."); } finally { loading.current = false; }
  }, [api, say]);

  useEffect(() => {
    if (!more || !top.current) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) void loadOlder(); }, { root: scroll.current, rootMargin: "500px 0px 0px" });
    io.observe(top.current);
    return () => io.disconnect();
  }, [more, loadOlder, msgs.length]);

  const goTo = useCallback((id: number) => {
    jump.current = id;
    if (list.current.some((m) => m.id === id)) setMsgs((l) => [...l]);
    else if ((list.current[0]?.id ?? 0) > id) void loadOlder(id);
    else { jump.current = 0; say("O mesaj artık yok."); }
  }, [loadOlder, say]);

  // Bildirimden gelen "#yorum-123" bağlantısı o mesaja gider.
  useEffect(() => {
    const read = () => { const m = /^#yorum-(\d+)$/.exec(location.hash); if (m) goTo(Number(m[1])); };
    if (location.hash) read();
    else if (unreadFrom && p.initial.items.filter((m) => m.id >= unreadFrom).length > 8) scroll.current?.querySelector("[data-unread]")?.scrollIntoView({ block: "center" });
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Telefon klavyesi açılınca yazma alanı klavyenin üstünde kalsın (iOS sayfayı küçültmez).
  useEffect(() => {
    const vv = visualViewport;
    if (embed || !vv) return;
    const r = document.documentElement;
    const fit = () => { r.style.setProperty("--vvh", `${vv.height}px`); r.style.setProperty("--vvt", `${vv.offsetTop}px`); };
    fit();
    vv.addEventListener("resize", fit);
    vv.addEventListener("scroll", fit);
    return () => { vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit); r.style.removeProperty("--vvh"); r.style.removeProperty("--vvt"); };
  }, [embed]);

  /* ---------- Yazma ---------- */
  const push = useCallback(async (x: Pending) => {
    const r = await call(api, "POST", { body: x.m.body, spoiler: x.spoiler, replyTo: x.replyTo, media: x.input, nonce: x.nonce });
    if (r.error || !r.items) {
      say(r.error ?? "Gönderilemedi.");
      setPend((l) => l.map((y) => (y.nonce === x.nonce ? { ...y, state: "hata" } : y)));
      return;
    }
    setPend((l) => l.filter((y) => y.nonce !== x.nonce));
    take(r.items);
  }, [api, say, take]);

  const send = (d: Draft) => {
    if (!me?.handle) return;
    const nonce = newId();
    const sp = d.spoiler === "" ? null : d.spoiler === "genel" ? 0 : Number(d.spoiler);
    const x: Pending = {
      nonce, input: d.input, spoiler: d.spoiler, replyTo: d.reply?.id ?? null, state: "gidiyor",
      m: {
        id: -Date.now(), handle: me.handle, pub: false, staff: false, mine: true, body: d.body, sp, at: Date.now(), edited: false, del: false, media: d.media, rx: [], own: 0,
        re: d.reply ? { id: d.reply.id, handle: d.reply.handle, mine: d.reply.mine, text: d.reply.sp !== null ? "Spoiler" : plain(d.reply.body).slice(0, 90) || "Ek" } : null,
      },
    };
    setPend((l) => [...l, x]);
    setReply(null);
    setNow(Date.now());
    requestAnimationFrame(() => scroll.current?.scrollTo({ top: 0, behavior: "instant" }));
    void push(x);
  };

  const react = useCallback(async (m: ChatMsg, e: string) => {
    if (m.id < 0) return;
    const vote = e.startsWith("oy:");
    const had = m.rx.find((r) => r.e === e)?.me ?? false;
    if (vote && had) return;
    const mine = me?.handle ?? "";
    // Dokunuş anında görünür; sunucu yanıtı sonra gelir.
    setMsgs((l) => l.map((x) => {
      if (x.id !== m.id) return x;
      let rx = x.rx;
      if (vote) rx = rx.map((r) => (r.me && r.e.startsWith("oy:") ? { ...r, n: r.n - 1, me: false } : r));
      rx = rx.some((r) => r.e === e)
        ? rx.map((r) => (r.e === e ? { ...r, n: r.n + (had ? -1 : 1), me: !had, who: had ? r.who.filter((w) => w !== mine) : [...r.who, mine] } : r))
        : [...rx, { e, n: 1, me: true, who: [mine] }];
      return { ...x, rx: rx.filter((r) => r.n > 0) };
    }));
    if (!had && !vote) rememberEmoji(e);
    const r = await call(`/api/sohbet/mesaj/${m.id}`, "POST", { emoji: e, on: !had });
    if (r.error) { say(r.error); void poll(); }
  }, [me?.handle, poll, say]);

  const act = useRef<OnAct>(() => {});
  useEffect(() => {
    act.current = (a, m, x) => {
      switch (a) {
        case "menu": setMenu({ m, at: x?.touch ? null : { x: x?.x ?? 0, y: x?.y ?? 0 }, view: "menu" }); break;
        case "emoji": setMenu({ m, at: { x: x?.x ?? 0, y: x?.y ?? 0 }, view: "emoji" }); break;
        case "alinti": if (canPost && !locked) { setEdit(null); setReply(m); comp.current?.focus(); } break;
        case "tepki": if (x?.emoji) void react(m, x.emoji); break;
        case "git": if (m.re) goTo(m.re.id); break;
        case "resim": setZoom({ m, i: x?.index ?? 0 }); break;
        case "etiket": if (canPost) comp.current?.mention(m.handle); break;
        case "tekrar": { const q = pendList.current.find((y) => y.m.id === m.id); if (q) { setPend((l) => l.map((y) => (y === q ? { ...y, state: "gidiyor" } : y))); void push(q); } break; }
        case "vazgec": setPend((l) => l.filter((y) => y.m.id !== m.id)); break;
      }
    };
  });
  const on = useCallback<OnAct>((a, m, x) => act.current(a, m, x), []);

  const saveEdit = async (body: string) => {
    const m = edit;
    setEdit(null);
    if (!m || body === m.body) return;
    setMsgs((l) => l.map((x) => (x.id === m.id ? { ...x, body, edited: true } : x)));
    const r = await call(`/api/sohbet/mesaj/${m.id}`, "PATCH", { body });
    if (r.error) { say(r.error); setMsgs((l) => l.map((x) => (x.id === m.id ? m : x))); }
  };
  const remove = async (m: ChatMsg) => {
    setMenu(null);
    const r = await call(`/api/sohbet/mesaj/${m.id}`, "DELETE");
    if (r.error) say(r.error);
    else setMsgs((l) => l.map((x) => (x.id === m.id ? { ...x, del: true, body: "", media: [], rx: [], re: null } : x)));
  };
  const copy = async (s: string, ok: string) => { setMenu(null); setPanel(null); try { await navigator.clipboard.writeText(s); say(ok); } catch { say("Kopyalanamadı."); } };

  /* ---------- Çizim ---------- */
  const shelves = useMemo(() => new Set([...p.people.filter((x) => x.pub).map((x) => x.handle), ...msgs.filter((m) => m.pub).map((m) => m.handle)]), [p.people, msgs]);
  const everyone = useMemo(() => {
    const seen = new Map<string, boolean>();
    for (const m of [...msgs].reverse()) if (!m.mine) seen.set(m.handle, m.pub);
    for (const x of p.people) if (!seen.has(x.handle)) seen.set(x.handle, x.pub);
    for (const h of here.people) if (!seen.has(h)) seen.set(h, false);
    seen.delete(me?.handle ?? "");
    return [...seen].map(([handle, pub]) => ({ handle, pub, here: here.people.includes(handle) })).sort((a, b) => Number(b.here) - Number(a.here));
  }, [msgs, p.people, here, me?.handle]);
  const all: { m: ChatMsg; state?: Pending["state"] }[] = [...msgs.map((m) => ({ m })), ...pend.map((x) => ({ m: x.m, state: x.state }))];
  // Sohbeti açan yazı, en eski mesajların başında ilk mesaj olarak görünür (kaydı mesaj değil başlıktır; tepki ve alıntı almaz).
  const intro = more ? null : info.intro;
  if (intro?.text) {
    const by = intro.by ?? SITE_NAME;
    all.unshift({ m: { id: 0, handle: by, pub: false, staff: false, mine: by === me?.handle, body: intro.text, sp: null, at: intro.at, edited: false, del: false, media: [], re: null, rx: [], own: 0 } });
  }
  const writing = Object.keys(typers).filter((h) => h !== me?.handle);
  const status = writing.length
    ? <span className="ch-typing">{writing.length > 2 ? "Birkaç kişi" : writing.join(" ve ")} yazıyor<i /><i /><i /></span>
    : <>{here.n > 0 && <span className="ch-live">{here.n} kişi burada</span>}{here.n > 0 && info.sub ? " · " : ""}{info.sub}</>;

  return (
    <section
      ref={root} aria-label={info.title} className={`ch-room ${embed ? "ch-embed" : ""}`}
      onDragOver={(e) => { if (canPost && e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDrag(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false); }}
      onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); setDrag(false); comp.current?.addFiles([...e.dataTransfer.files]); } }}
    >
      <header className="ch-hd">
        {!embed && <Link href="/sohbet" className="ch-ic md:hidden" aria-label="Sohbet listesine dön"><ChevronLeft /></Link>}
        {!embed && <RoomFace icon={info.icon} cover={info.cover} kind={info.kind} />}
        <div className="ch-hd-t">
          {embed ? <h2>{info.title}</h2> : <h1>{info.title}</h1>}
          <p aria-live="polite">{status}</p>
        </div>
        {!embed && <button type="button" className="ch-ic md:hidden" onClick={() => shell?.setDrawer(true)} aria-label="Diğer sohbetler" title="Diğer sohbetler"><MessagesSquare />{Boolean(shell?.unread) && <b>{shell!.unread > 99 ? "99+" : shell!.unread}</b>}</button>}
        <button type="button" className="ch-ic" onClick={() => setPanel("kisi")} aria-label="Sohbettekiler" title="Sohbettekiler"><Users /></button>
        {!embed && <button type="button" className="ch-ic" onClick={() => setPanel("ayar")} aria-label="Sohbet ayarları" title="Diğer"><Ellipsis /></button>}
      </header>

      <div
        ref={scroll} className="ch-scroll" tabIndex={0} role="log" aria-label="Mesajlar"
        onScroll={() => { const b = bottom(); setAway(!b); if (b) { setFresh(0); markRead(); } }}
      >
        <div className="ch-list">
          <div ref={top} className="ch-top">{more && <span className="ch-spin" aria-label="Eski mesajlar yükleniyor" />}</div>
          {intro && (
            <div className="ch-intro">
              <RoomFace icon={info.icon} cover={info.cover} kind={info.kind} big />
              <b>{info.title}</b>
              {!intro.text && info.kind !== "room" && <small>{intro.by ? `@${intro.by}` : SITE_NAME} açtı · {dayLabel(intro.at, now)} {clock(intro.at)}</small>}
              {info.link && <Link href={info.link.href} className="glass-btn text-xs">{info.link.label}</Link>}
            </div>
          )}
          {all.map(({ m, state }, i) => {
            const prev = all[i - 1]?.m, next = all[i + 1]?.m;
            const day = !prev || dayKey(prev.at) !== dayKey(m.at);
            const split = m.id === unreadFrom;
            return (
              <Fragment key={state ? `p${m.id}` : m.id}>
                {day && <div className="ch-day"><span>{dayLabel(m.at, now)}</span></div>}
                {split && <div className="ch-day ch-unread" data-unread><span>Yeni mesajlar</span></div>}
                <Message
                  m={m} state={state} fresh={state !== undefined || (born.has(m.id) && !m.mine)} first={day || split || !sameGroup(prev, m)} last={!next || !sameGroup(m, next)}
                  me={me?.handle ?? null} canPost={canPost && !locked} readUpTo={p.readUpTo} shelves={shelves} on={on}
                />
              </Fragment>
            );
          })}
          {!msgs.length && !pend.length && canPost && (
            <div className="ch-empty">
              <p>{info.kind === "question" ? "Bu cilt sende varsa ilk cevabı sen yaz!" : "Buralar sessiz… Buzu sen kır!"}</p>
              <div>{["Selam!", "Şu an ne okuyorsunuz?", "Bunu bekliyordum!"].map((s) => <button key={s} type="button" className="chip" onClick={() => comp.current?.insert(s)}>{s}</button>)}</div>
            </div>
          )}
        </div>
      </div>

      {away && (
        <button type="button" className="ch-down" onClick={() => toEnd()} aria-label="En alta in"><ArrowDown />{fresh > 0 && <b>{fresh}</b>}</button>
      )}
      {toast && <p className="ch-toast" role="status">{toast}</p>}
      {drag && <div className="ch-dropzone"><span><ImagePlus /> Bırak, sohbete eklensin</span></div>}

      {locked && !me?.admin ? (
        <p className="ch-note"><Lock /> Bu sohbet kilitlendi; yeni mesaj yazılamaz.</p>
      ) : canPost ? (
        <Composer
          ref={comp} room={room} me={me!.handle!} people={everyone} maxVolume={p.maxVolume} reply={reply} edit={edit}
          placeholder={embed ? "Yorumunu yaz…" : "Mesaj yaz…"} onSend={send} onEdit={(b) => void saveEdit(b)}
          onCancel={() => { setReply(null); setEdit(null); }}
          onEditLast={() => { const m = list.current.findLast((x) => x.mine && !x.del); if (m) { setReply(null); setEdit(m); } }}
          onTyping={() => void call(`${api}/durum`, "POST", { yaziyor: true })}
        />
      ) : (
        <div className="ch-note"><CannotPost problem={p.problem ?? "Yazmak için giriş yapmalısın."} back={p.back} /></div>
      )}

      {/* ---------- Pencereler ---------- */}
      {menu && (
        <Overlay title="Mesaj" at={menu.at} onClose={() => setMenu(null)}>
          {menu.view === "emoji" ? (
            <EmojiGrid onPick={(e) => { void react(menu.m, e); setMenu(null); }} />
          ) : menu.view === "sil" ? (
            <div className="ch-ask"><p>Mesaj herkes için silinsin mi?</p><button type="button" className="glass-btn glass-btn-danger text-sm" onClick={() => void remove(menu.m)}>Mesajı sil</button><button type="button" className="glass-btn text-sm" onClick={() => setMenu(null)}>Vazgeç</button></div>
          ) : menu.view === "sikayet" ? (
            <ul className="ch-menu">
              {REPORT_REASONS.map(([k, t]) => (
                <li key={k}><button type="button" onClick={async () => {
                  const f = new FormData();
                  f.set("kind", "post"); f.set("targetId", String(menu.m.id)); f.set("reason", k);
                  setMenu(null);
                  const r = await reportContent({}, f).catch(() => ({ error: "Gönderilemedi.", ok: undefined }));
                  say(r.ok ?? r.error ?? "");
                }}>{t}</button></li>
              ))}
            </ul>
          ) : (
            <>
              {canPost && !locked && (
                <div className="ch-quick">
                  {QUICK.map((e) => <button key={e} type="button" aria-pressed={menu.m.rx.some((r) => r.e === e && r.me)} onClick={() => { void react(menu.m, e); setMenu(null); }}>{e}</button>)}
                  <button type="button" onClick={() => setMenu({ ...menu, view: "emoji" })} aria-label="Başka tepki"><Plus /></button>
                </div>
              )}
              <ul className="ch-menu">
                {canPost && !locked && <li><button type="button" onClick={() => { on("alinti", menu.m); setMenu(null); }}><i><Reply /></i>Alıntıla</button></li>}
                {canPost && !menu.m.mine && !locked && <li><button type="button" onClick={() => { on("etiket", menu.m); setMenu(null); }}><i><AtSign /></i>@{menu.m.handle} etiketle</button></li>}
                {menu.m.body && <li><button type="button" onClick={() => void copy(menu.m.body, "Mesaj kopyalandı")}><i><Copy /></i>Metni kopyala</button></li>}
                {info.id && <li><button type="button" onClick={() => void copy(`${location.origin}/tartisma/${info.id}#yorum-${menu.m.id}`, "Bağlantı kopyalandı")}><i><Link2 /></i>Bağlantıyı kopyala</button></li>}
                {menu.m.mine && !locked && <li><button type="button" onClick={() => { setReply(null); setEdit(menu.m); setMenu(null); }}><i><Pencil /></i>Düzenle</button></li>}
                {menu.m.mine && <li><button type="button" className="ch-red" onClick={() => setMenu({ ...menu, view: "sil" })}><i><Trash2 /></i>Sil</button></li>}
                {me && !menu.m.mine && <li><button type="button" className="ch-red" onClick={() => setMenu({ ...menu, view: "sikayet" })}><i><Flag /></i>Şikâyet et</button></li>}
              </ul>
              {menu.m.rx.some((r) => !r.e.startsWith("oy:")) && (
                <p className="ch-whos">{menu.m.rx.filter((r) => !r.e.startsWith("oy:")).map((r) => <span key={r.e}>{r.e} {r.who.map((w) => `@${w}`).join(", ")}{r.n > r.who.length ? ` +${r.n - r.who.length}` : ""}</span>)}</p>
              )}
            </>
          )}
        </Overlay>
      )}

      {panel === "kisi" && (
        <Overlay title={`Sohbettekiler${here.n ? ` · ${here.n} kişi burada` : ""}`} onClose={() => setPanel(null)}>
          <ul className="ch-people">
            {everyone.map((x) => (
              <li key={x.handle}>
                <span className={x.here ? "ch-on" : ""}><Avatar handle={x.handle} size="sm" /></span>
                <b>@{x.handle}</b>
                {x.pub && <Link href={`/raf/${x.handle}`} prefetch={false} className="glass-btn text-xs">Rafı</Link>}
                {canPost && !locked && <button type="button" className="glass-btn text-xs" onClick={() => { setPanel(null); setTimeout(() => comp.current?.mention(x.handle), 30); }}>Etiketle</button>}
              </li>
            ))}
            {!everyone.length && <li className="ch-none">Şimdilik kimse yok. İlk mesaj senden!</li>}
          </ul>
        </Overlay>
      )}
      {panel === "ayar" && (
        <Overlay title="Sohbet" onClose={() => setPanel(null)}>
          <ul className="ch-menu">
            {info.link && <li><Link href={info.link.href}><i><BookOpen /></i>{info.link.label}</Link></li>}
            {info.id && <li><button type="button" onClick={() => void copy(`${location.origin}/tartisma/${info.id}`, "Bağlantı kopyalandı")}><i><Link2 /></i>Sohbet bağlantısını kopyala</button></li>}
            {me && info.id && info.kind !== "room" && (
              <li><button type="button" onClick={async () => { const v = !muted; setMuted(v); setPanel(null); const r = await call(`${api}/durum`, "POST", { sessiz: v }); say(r.error ?? (v ? "Sessize alındı; yalnızca etiketlenince haber gelir" : "Bildirimler açık")); dispatchEvent(new Event(ROOMS_CHANGED)); }}><i>{muted ? <Bell /> : <BellOff />}</i>{muted ? "Sesi aç" : "Sessize al"}</button></li>
            )}
            <li><Link href="/topluluk/kurallar"><i><ScrollText /></i>Topluluk kuralları</Link></li>
            <li><Link href="/gizlilik#sohbet-sorumluluk"><i><Scale /></i>Sorumluluk reddi</Link></li>
            {me?.admin && info.id && (["pinned", "locked", "hidden"] as const).map((flag) => (
              <li key={flag}><button type="button" onClick={async () => {
                const f = new FormData();
                f.set("threadId", String(info.id)); f.set("flag", flag); f.set("on", info[flag] ? "0" : "1");
                setPanel(null);
                await threadFlagsAction(f);
                router.refresh();
                void poll();
              }}><i>{flag === "pinned" ? (info.pinned ? <PinOff /> : <Pin />) : flag === "locked" ? (info.locked ? <LockOpen /> : <Lock />) : info.hidden ? <Eye /> : <EyeOff />}</i>{flag === "pinned" ? (info.pinned ? "Sabitlemeyi kaldır" : "Sabitle") : flag === "locked" ? (info.locked ? "Kilidi aç" : "Kilitle") : info.hidden ? "Görünür yap" : "Gizle"}</button></li>
            ))}
          </ul>
        </Overlay>
      )}
      {zoom && (() => {
        const pics = zoom.m.media.filter((x) => x.t === "img");
        const x = pics[zoom.i];
        return x && (
          <Overlay title="Fotoğraf" bare onClose={() => setZoom(null)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imgUrl(x.name)} alt={`@${zoom.m.handle} fotoğrafı`} width={x.w} height={x.h} className="ch-zoom" onClick={() => (pics.length > 1 ? setZoom({ ...zoom, i: (zoom.i + 1) % pics.length }) : setZoom(null))} />
            <button type="button" className="ch-ic ch-zoom-x" onClick={() => setZoom(null)} aria-label="Kapat"><X /></button>
            {pics.length > 1 && <span className="ch-zoom-n">{zoom.i + 1} / {pics.length}</span>}
          </Overlay>
        );
      })()}
    </section>
  );
}
