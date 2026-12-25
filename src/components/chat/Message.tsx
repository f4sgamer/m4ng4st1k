"use client";
import { ChartColumn, Check, Clapperboard, Clock, Ellipsis, EyeOff, LibraryBig, Reply, SmilePlus, Trash2 } from "lucide-react";
import Link from "next/link";
import { memo, useRef, useState } from "react";
import { Avatar } from "@/components/community/Avatar";
import { clock, gifUrl, imgUrl, jumbo, SITE_NAME, type ChatMsg, type Media } from "@/lib/chat-shared";
import { spoilerHidden, spoilerLabel } from "@/lib/community-shared";
import { Mini } from "./Mini";
import { RichText } from "./RichText";
import { Sticker } from "./Sticker";

export type MsgAct = "menu" | "alinti" | "tepki" | "emoji" | "git" | "resim" | "tekrar" | "vazgec" | "etiket";
export type OnAct = (act: MsgAct, m: ChatMsg, extra?: { emoji?: string; x?: number; y?: number; touch?: boolean; index?: number }) => void;

/** Kullanıcı adından sabit bir renk tonu: herkes sohbette hep aynı renkte görünür. */
export function hue(handle: string): number {
  let h = 7;
  for (const c of handle) h = (h * 33 + c.charCodeAt(0)) >>> 0;
  return (h % 24) * 15;
}

function Poll({ m, media, on, locked }: { m: ChatMsg; media: Extract<Media, { t: "anket" }>; on: OnAct; locked: boolean }) {
  const votes = media.o.map((_, i) => m.rx.find((r) => r.e === `oy:${i}`));
  const total = votes.reduce((s, v) => s + (v?.n ?? 0), 0);
  return (
    <div className="ch-poll">
      <b><ChartColumn /> {media.q}</b>
      {media.o.map((o, i) => {
        const pct = total ? Math.round(((votes[i]?.n ?? 0) / total) * 100) : 0;
        return (
          <button key={o} type="button" disabled={locked} aria-pressed={Boolean(votes[i]?.me)} title={votes[i]?.who.map((w) => `@${w}`).join(", ")}
            onClick={() => on("tepki", m, { emoji: `oy:${i}` })}>
            <i style={{ transform: `scaleX(${pct / 100})` }} />
            <span>{votes[i]?.me && <><Check /> </>}{o}</span><small>%{pct}</small>
          </button>
        );
      })}
      <small>{total ? `${total} oy` : "İlk oyu sen ver"}</small>
    </div>
  );
}

function Attachments({ m, on, locked }: { m: ChatMsg; on: OnAct; locked: boolean }) {
  const imgs = m.media.filter((x) => x.t === "img");
  const one = m.media[0];
  if (!one) return null;
  if (imgs.length) {
    return (
      <div className={`ch-imgs ch-imgs-${imgs.length}`}>
        {imgs.map((x, i) => (
          <button key={x.name} type="button" onClick={() => on("resim", m, { index: i })} aria-label="Fotoğrafı büyüt"
            style={imgs.length === 1 ? { aspectRatio: `${x.w}/${x.h}`, width: Math.min(320, x.w, (360 * x.w) / x.h) } : undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imgUrl(x.name)} alt={`@${m.handle} fotoğrafı`} width={x.w} height={x.h} loading="lazy" decoding="async" />
          </button>
        ))}
      </div>
    );
  }
  if (one.t === "gif") {
    return (
      <figure className="ch-gif" style={{ width: Math.min(280, (240 * one.w) / one.h) }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={gifUrl(one.id)} alt={one.from ? `${one.from} GIF` : "GIF"} width={one.w} height={one.h} loading="lazy" decoding="async" />
        {one.from && <figcaption><Clapperboard /> {one.from}</figcaption>}
      </figure>
    );
  }
  if (one.t === "stk") return <Sticker id={one.id} />;
  if (one.t === "manga") {
    return (
      <Link href={one.href} prefetch={false} className="ch-card">
        <span className="ch-mini"><Mini cover={one.cover} /></span>
        <span className="min-w-0"><b>{one.title}</b><small>{one.sub}</small><em>Fiyatlara bak ›</em></span>
      </Link>
    );
  }
  return one.t === "anket" ? <Poll m={m} media={one} on={on} locked={locked} /> : null;
}

type Props = {
  m: ChatMsg; first: boolean; last: boolean; me: string | null; canPost: boolean; readUpTo: number; shelves: ReadonlySet<string>; on: OnAct;
  state?: "gidiyor" | "hata"; fresh?: boolean;
};

export const Message = memo(function Message({ m, first, last, me, canPost, readUpTo, shelves, on, state, fresh }: Props) {
  const [show, setShow] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const touch = useRef({ x: 0, y: 0, dx: 0, mode: "" as "" | "kaydir" | "iptal", timer: 0, tap: 0, held: false });
  // Kapalı mesaj her okurun kendi ekranında, dokununca açılır; gönderen de dahil. Seçilen cilde kadar okumuş olana açık gelir.
  const veil = !show && spoilerHidden(m.sp, readUpTo);
  const big = !m.media.length && !m.re && m.sp === null ? jumbo(m.body) : 0;
  const naked = big > 0 || m.media[0]?.t === "stk";
  const chips = m.rx.filter((r) => !r.e.startsWith("oy:"));
  const real = m.id > 0 && !m.del;

  if (m.del) {
    return (
      <div id={`yorum-${m.id}`} className={`ch-row ${m.mine ? "ch-me" : ""} ch-first`} data-id={m.id}>
        {!m.mine && <span className="ch-av"><Avatar handle={m.handle} size="sm" /></span>}
        <p className="ch-gone"><Trash2 /> Bu mesaj silindi</p>
      </div>
    );
  }

  const content = <Attachments m={m} on={on} locked={!canPost || !real} />;
  const words = m.body && <RichText text={m.body} me={me} shelves={shelves} />;

  // Dokunmatik: sağa kaydır = alıntıla, basılı tut = menü, çift dokun = ❤️
  const start = (e: React.TouchEvent) => {
    const t = touch.current, p = e.touches[0];
    clearTimeout(t.timer);
    if (!real || e.touches.length > 1) { t.mode = "iptal"; return; }
    Object.assign(t, { x: p.clientX, y: p.clientY, dx: 0, mode: "", held: false });
    t.timer = window.setTimeout(() => {
      if (t.mode) return;
      t.mode = "iptal";
      t.held = true;
      navigator.vibrate?.(12);
      on("menu", m, { touch: true });
    }, 420);
  };
  const move = (e: React.TouchEvent) => {
    const t = touch.current, p = e.touches[0];
    if (t.mode === "iptal") return;
    const dx = p.clientX - t.x, dy = p.clientY - t.y;
    if (!t.mode) {
      if (Math.abs(dx) < 9 && Math.abs(dy) < 9) return;
      clearTimeout(t.timer);
      t.mode = canPost && dx > 0 && dx > Math.abs(dy) * 1.4 ? "kaydir" : "iptal";
      if (t.mode === "iptal") return;
    }
    const was = t.dx;
    t.dx = Math.max(0, Math.min(78, dx * 0.75));
    if (was < 52 && t.dx >= 52) navigator.vibrate?.(8);
    row.current?.style.setProperty("--dx", `${t.dx}px`);
    row.current?.toggleAttribute("data-swipe", true);
  };
  const end = (e: React.TouchEvent) => {
    const t = touch.current;
    clearTimeout(t.timer);
    // Menü açıkken parmak kalkınca oluşan "tıklama" menüyü kapatmasın ya da bir seçeneğe basmasın.
    if (t.held) { t.held = false; if (e.cancelable) e.preventDefault(); }
    if (t.mode === "kaydir") {
      row.current?.toggleAttribute("data-swipe", false);
      row.current?.style.setProperty("--dx", "0px");
      if (t.dx >= 52) on("alinti", m);
    } else if (!t.mode && canPost && real && !(e.target as Element).closest("a,button,[role=button]")) {
      if (e.timeStamp - t.tap < 300) { on("tepki", m, { emoji: "❤️" }); t.tap = 0; } else t.tap = e.timeStamp;
    }
    t.mode = "iptal";
  };

  return (
    <div
      ref={row} id={m.id > 0 ? `yorum-${m.id}` : undefined} data-id={m.id}
      className={`ch-row ${m.mine ? "ch-me" : ""} ${first ? "ch-first" : ""} ${last ? "ch-last" : ""} ${naked ? "ch-naked" : ""} ${fresh ? "ch-new" : ""} ${state ? `ch-${state}` : ""}`}
      style={{ "--h": hue(m.handle) } as React.CSSProperties}
      onTouchStart={start} onTouchMove={move} onTouchEnd={end} onTouchCancel={end}
      onContextMenu={(e) => { if (touch.current.mode === "iptal" && matchMedia("(pointer: coarse)").matches) e.preventDefault(); }}
    >
      <span className="ch-swipe" aria-hidden><Reply /></span>
      {!m.mine && (
        <span className="ch-av">
          {first && (m.handle === SITE_NAME ? <Avatar handle={null} size="sm" /> : <button type="button" onClick={() => on("etiket", m)} aria-label={`@${m.handle} kişisini etiketle`} tabIndex={-1}><Avatar handle={m.handle} size="sm" /></button>)}
        </span>
      )}
      <div className="ch-col">
        <div className="ch-bub">
          {first && !m.mine && (
            <div className="ch-who">
              {m.pub ? <Link href={`/raf/${m.handle}`} prefetch={false}>{m.handle}</Link> : <span>{m.handle}</span>}
              {m.staff && <i className="ch-staff">Yönetici</i>}
              {m.own > 0 && <i title="Bu seriden kitaplığındaki cilt sayısı"><LibraryBig /> {m.own}</i>}
            </div>
          )}
          {m.re && (
            <button type="button" className="ch-quote" onClick={() => on("git", m)} style={{ "--h": hue(m.re.handle) } as React.CSSProperties}>
              <b>{m.re.mine ? "Sen" : m.re.handle}</b><span>{m.re.text}</span>
            </button>
          )}
          {m.sp !== null && <span className="ch-splabel"><EyeOff /> {spoilerLabel(m.sp)}{veil && " · görmek için dokun"}</span>}
          {veil ? (
            <div
              role="button" tabIndex={0} className="ch-veil" aria-label={`${spoilerLabel(m.sp)}, görmek için dokun`} onClick={() => setShow(true)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setShow(true); } }}
            >
              <div aria-hidden inert>
                {m.media.length > 0 && <div className="ch-veil-m">{content}</div>}
                {words && <p className="ch-text"><span className="ch-sp ch-sp-shut"><span>{words}</span></span></p>}
              </div>
              {m.media.length > 0 && <b aria-hidden>Spoiler</b>}
            </div>
          ) : (
            <>
              {content}
              {words && <p className={`ch-text ${big ? `ch-big-${big}` : ""}`}>{words}</p>}
            </>
          )}
          <span className="ch-time">
            {m.edited && "düzenlendi · "}
            <time dateTime={new Date(m.at).toISOString()}>{clock(m.at)}</time>
            {m.mine && state !== "hata" && <> {state === "gidiyor" ? <Clock /> : <Check />}</>}
          </span>
        </div>
        {chips.length > 0 && (
          <div className="ch-rx">
            {chips.map((r) => (
              <button key={r.e} type="button" aria-pressed={r.me} disabled={!canPost} title={r.who.map((w) => `@${w}`).join(", ")}
                aria-label={`${r.e} ${r.n} kişi`} onClick={() => on("tepki", m, { emoji: r.e })}>
                <span>{r.e}</span>{r.n > 1 && r.n}
              </button>
            ))}
          </div>
        )}
        {state === "hata" && (
          <div className="ch-fail">Gönderilemedi. <button type="button" onClick={() => on("tekrar", m)}>Tekrar dene</button><button type="button" onClick={() => on("vazgec", m)}>Vazgeç</button></div>
        )}
      </div>
      {real && (
        <div className="ch-tools">
          {canPost && (
            <>
              {["❤️", "😂", "🔥"].map((e) => <button key={e} type="button" onClick={() => on("tepki", m, { emoji: e })} aria-label={`${e} tepkisi ver`}>{e}</button>)}
              <button type="button" onClick={(e) => on("emoji", m, { x: e.clientX, y: e.clientY })} aria-label="Başka tepki" title="Tepki ver"><SmilePlus /></button>
              <button type="button" onClick={() => on("alinti", m)} aria-label="Alıntıla" title="Alıntıla"><Reply /></button>
            </>
          )}
          <button type="button" onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); on("menu", m, { x: b.left, y: b.bottom }); }} aria-label="Mesaj menüsü" title="Diğer"><Ellipsis /></button>
        </div>
      )}
    </div>
  );
});
