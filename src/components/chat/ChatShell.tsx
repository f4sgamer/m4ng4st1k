"use client";
import { BellOff, BookOpen, Lock, Pin, Plus, X } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useActionState, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { openThread } from "@/app/topluluk/actions";
import { listTime, type RoomItem } from "@/lib/chat-shared";
import { LIMITS } from "@/lib/community-shared";
import { Mini } from "./Mini";
import { Overlay } from "./Overlay";
import { RoomIcon } from "./RoomIcon";
import { MangaSearch, type MangaPick } from "./Pickers";

/** Sohbette bir şey değişince (yeni mesaj, okundu) yan listeyi tazeler. */
export const ROOMS_CHANGED = "sohbet:degisti";

type Shell = { drawer: boolean; setDrawer: (v: boolean) => void; unread: number };
const Ctx = createContext<Shell | null>(null);
export const useShell = () => useContext(Ctx);

export function RoomFace({ icon, cover, kind, big = false }: { icon: string | null; cover: string | null; kind: string; big?: boolean }) {
  return (
    <span className={`ch-face ${big ? "ch-face-big" : ""} ${kind === "room" ? "ch-face-room" : ""}`} aria-hidden>
      {kind === "room" ? <RoomIcon icon={icon} kind={kind} /> : <Mini cover={cover} fallback={<RoomIcon kind={kind} />} w={big ? 96 : 48} h={big ? 140 : 70} />}
    </span>
  );
}

function Going() {
  const { pending } = useLinkStatus();
  return pending ? <i className="ch-spin" aria-hidden /> : null;
}

const FILTERS = [["hepsi", "Hepsi"], ["benim", "Benimkiler"], ["okunmamis", "Okunmamış"]] as const;

function RoomList({ rooms, active, q, setQ, now, onGo, onNew, loggedIn, input }: {
  rooms: RoomItem[]; active: number; q: string; setQ: (s: string) => void; now: number; onGo: () => void; onNew: () => void; loggedIn: boolean; input: React.Ref<HTMLInputElement>;
}) {
  const router = useRouter();
  const [f, setF] = useState<(typeof FILTERS)[number][0]>("hepsi");
  const list = rooms.filter((r) => f === "hepsi" || (f === "benim" ? r.joined : r.unread > 0));
  const groups: [string, RoomItem[]][] = q
    ? [["Sonuçlar", list]]
    : [["Odalar", list.filter((r) => r.kind === "room")], ["Sohbetler", list.filter((r) => r.kind !== "room" && (r.posts > 0 || r.joined || r.pinned))], ["Yeni açılanlar", list.filter((r) => r.kind !== "room" && !r.posts && !r.joined && !r.pinned)]];
  return (
    <>
      <div className="ch-side-hd">
        <h2>Sohbetler</h2>
        <button type="button" className="ch-ic" onClick={onNew} aria-label="Yeni sohbet aç" title="Yeni sohbet aç"><Plus /></button>
      </div>
      <div className="ch-side-q">
        <input ref={input} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sohbet ya da seri ara" aria-label="Sohbet ara" className="ch-search" />
        {loggedIn && !q && (
          <div className="ch-chips" role="group" aria-label="Süzgeç">
            {FILTERS.map(([k, l]) => <button key={k} type="button" aria-pressed={f === k} onClick={() => setF(k)}>{l}</button>)}
          </div>
        )}
      </div>
      <nav aria-label="Sohbet listesi" className="ch-side-list">
        {groups.map(([name, items]) => items.length > 0 && (
          <section key={name}>
            <h3>{name}</h3>
            <ul>
              {items.map((r) => (
                <li key={r.id}>
                  <Link href={`/tartisma/${r.id}`} prefetch={false} onPointerEnter={() => router.prefetch(`/tartisma/${r.id}`)} onClick={onGo} aria-current={r.id === active ? "page" : undefined} className={r.unread ? "ch-un" : ""}>
                    <RoomFace icon={r.icon} cover={r.cover} kind={r.kind} />
                    <span className="ch-ri">
                      <span><b>{r.pinned && <><Pin /> </>}{r.title}</b><time suppressHydrationWarning>{r.posts || r.kind !== "room" ? listTime(r.at, now) : ""}</time></span>
                      <span><small>{r.last ? <><em>{r.last.handle}:</em> {r.last.text}</> : r.series ?? "İlk mesajı sen yaz"}</small><Going />{r.muted ? <i aria-label="Sessiz"><BellOff /></i> : null}{r.locked ? <i aria-label="Kilitli"><Lock /></i> : null}{r.unread > 0 && <strong aria-label={`${r.unread} okunmamış`}>{r.unread > 99 ? "99+" : r.unread}</strong>}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!list.length && <p className="ch-none">{q ? "Eşleşen sohbet yok. Artı düğmesiyle sen açabilirsin." : f === "okunmamis" ? "Hepsini okudun." : "Henüz bir sohbete katılmadın."}</p>}
      </nav>
    </>
  );
}

function NewChat({ onClose }: { onClose: () => void }) {
  const [state, action, pending] = useActionState(openThread, {});
  const [s, setS] = useState<(MangaPick & { id: number }) | null>(null);
  const [find, setFind] = useState(false);
  // Hata dönerse ya da seri aramaya geçilirse yazılanlar kaybolmaz.
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [err, setErr] = useState("");
  const pick = async (m: MangaPick) => {
    setFind(false);
    const r = (await fetch(`/api/sohbet/seri?slug=${encodeURIComponent(m.slug)}`).then((x) => x.json()).catch(() => null)) as { id?: number } | null;
    if (r?.id) setS({ ...m, id: r.id });
    else setErr("Seri bulunamadı, tekrar dene.");
  };
  return (
    <Overlay title="Yeni sohbet aç" onClose={onClose}>
      {find ? <><MangaSearch seriesOnly onPick={(m) => void pick(m)} /><button type="button" className="glass-btn mt-2 text-xs" onClick={() => setFind(false)}>Geri</button></> : (
        <form action={action} className="space-y-2.5">
          <input type="hidden" name="kind" value="discussion" />
          {s ? <input type="hidden" name="seriesId" value={s.id} /> : <input type="hidden" name="genel" value="1" />}
          <input name="title" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={6} maxLength={LIMITS.threadTitle} autoFocus placeholder="Konu: Berserk Deluxe mü normal baskı mı?" aria-label="Sohbetin konusu" className="ch-search font-bold" />
          <textarea name="body" value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={LIMITS.threadBody} placeholder="Birkaç cümleyle başlat (isteğe bağlı)" aria-label="Açıklama" className="ch-search" />
          {s ? (
            <p className="ch-tag"><BookOpen /> {s.title}<button type="button" onClick={() => setS(null)} aria-label="Seriyi çıkar"><X /></button></p>
          ) : (
            <button type="button" className="glass-btn w-full text-sm" onClick={() => setFind(true)}><BookOpen /> Bir seriye bağla (isteğe bağlı)</button>
          )}
          {(state.error || err) && <p role="alert" className="ch-err">{state.error || err}</p>}
          <button type="submit" disabled={pending} className="btn-primary w-full text-sm disabled:opacity-50">{pending ? "Açılıyor…" : "Sohbeti aç"}</button>
        </form>
      )}
    </Overlay>
  );
}

/** Sohbet ekranının çerçevesi: solda oda listesi, sağda açık sohbet. Telefonda ikisi ayrı ekrandır. */
export function ChatShell({ initial, now: serverNow, loggedIn, children }: { initial: RoomItem[]; now: number; loggedIn: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const active = Number(/^\/tartisma\/(\d+)/.exec(path)?.[1] ?? 0);
  const [rooms, setRooms] = useState(initial);
  const [found, setFound] = useState<RoomItem[] | null>(null);
  const [now, setNow] = useState(serverNow);
  const [q, setQ] = useState("");
  const [drawer, setDrawer] = useState(false);
  const [creating, setCreating] = useState(false);
  const search = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    if (document.hidden) return;
    const r = await fetch("/api/sohbet/odalar").catch(() => null);
    if (!r?.ok) return;
    const d = (await r.json()) as { rooms: RoomItem[]; now: number };
    setRooms(d.rooms);
    setNow(d.now);
  }, []);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { clearTimeout(t); t = setTimeout(load, 700); };
    addEventListener(ROOMS_CHANGED, soon);
    addEventListener("visibilitychange", soon);
    const every = setInterval(load, 25_000);
    return () => { clearTimeout(t); clearInterval(every); removeEventListener(ROOMS_CHANGED, soon); removeEventListener("visibilitychange", soon); };
  }, [load]);

  const term = q.trim();
  useEffect(() => {
    if (term.length < 2) { setFound(null); return; }
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      const r = await fetch(`/api/sohbet/odalar?q=${encodeURIComponent(term)}`, { signal: ctl.signal }).catch(() => null);
      if (r?.ok) setFound(((await r.json()) as { rooms: RoomItem[] }).rooms);
    }, 220);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [term]);

  // Ctrl+K: sohbet ara · Alt+↑/↓: önceki/sonraki sohbet
  const order = useRef<number[]>([]);
  useEffect(() => { order.current = [...rooms.filter((r) => r.kind === "room"), ...rooms.filter((r) => r.kind !== "room" && (r.posts > 0 || r.joined || r.pinned))].map((r) => r.id); }, [rooms]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setDrawer(true); search.current?.focus(); }
      else if (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp") && order.current.length) {
        e.preventDefault();
        const l = order.current, i = l.indexOf(active);
        router.push(`/tartisma/${l[(i + (e.key === "ArrowDown" ? 1 : l.length - 1) + (i < 0 && e.key === "ArrowUp" ? 1 : 0)) % l.length]}`);
      } else if (e.key === "Escape") setDrawer(false);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [active, router]);

  // Açılan yeni sohbete geçilince pencere kapanır, liste tazelenir.
  useEffect(() => { setCreating(false); void load(); }, [path, load]);

  const unread = rooms.reduce((s, r) => s + (r.id === active || r.muted ? 0 : r.unread), 0);
  const ctx = useMemo(() => ({ drawer, setDrawer, unread }), [drawer, unread]);
  const shown = (term.length >= 2 ? found ?? [] : rooms).map((r) => (r.id === active ? { ...r, unread: 0 } : r));
  return (
    <Ctx.Provider value={ctx}>
      <div className="ch-shell" data-room={active ? "" : undefined} data-drawer={drawer ? "" : undefined}>
        <div className="ch-dim" onClick={() => setDrawer(false)} aria-hidden />
        <aside className="ch-side" aria-label="Sohbetler">
          <RoomList rooms={shown} active={active} q={q} setQ={setQ} now={now} onGo={() => { setDrawer(false); setQ(""); }} onNew={() => (loggedIn ? setCreating(true) : router.push("/giris?don=%2Fsohbet"))} loggedIn={loggedIn} input={search} />
        </aside>
        <div className="ch-main">{children}</div>
      </div>
      {creating && <NewChat onClose={() => setCreating(false)} />}
    </Ctx.Provider>
  );
}
