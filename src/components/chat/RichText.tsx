"use client";
import Link from "next/link";
import { Fragment, useState } from "react";
import { rich, type Rich } from "@/lib/chat-shared";

function Hidden({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return open ? (
    <span className="ch-sp ch-sp-open">{children}</span>
  ) : (
    <span
      role="button" tabIndex={0} className="ch-sp ch-sp-shut" aria-label="Spoiler, görmek için dokun"
      onClick={(e) => { e.stopPropagation(); setOpen(true); }}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(true); } }}
    >
      <span aria-hidden inert>{children}</span>
    </span>
  );
}

const HOST = /^https?:\/\/(www\.)?mangastik\.com(?=\/|$)/i;

/** Mesaj metni. HTML hiçbir zaman işlenmez; yalnızca ayrıştırıcının ürettiği öğeler çizilir. */
export function RichText({ text, me, shelves }: { text: string; me?: string | null; shelves?: ReadonlySet<string> }) {
  const draw = (nodes: Rich[]): React.ReactNode => nodes.map((n, i) => {
    if (typeof n === "string") return <Fragment key={i}>{n}</Fragment>;
    switch (n.t) {
      case "b": return <strong key={i}>{draw(n.c)}</strong>;
      case "i": return <em key={i}>{draw(n.c)}</em>;
      case "s": return <s key={i}>{draw(n.c)}</s>;
      case "sp": return <Hidden key={i}>{draw(n.c)}</Hidden>;
      case "code": return <code key={i}>{n.v}</code>;
      case "at": {
        const cls = `ch-at ${n.v === me ? "ch-at-me" : ""}`;
        return shelves?.has(n.v) ? <Link key={i} href={`/raf/${n.v}`} prefetch={false} className={cls}>@{n.v}</Link> : <span key={i} className={cls}>@{n.v}</span>;
      }
      case "a": {
        const v = n.v.length > 60 ? `${n.v.slice(0, 57)}…` : n.v;
        return HOST.test(n.href)
          ? <Link key={i} href={n.href.replace(HOST, "") || "/"} prefetch={false}>{v}</Link>
          : <a key={i} href={n.href} target="_blank" rel="ugc nofollow noopener noreferrer">{v}</a>;
      }
    }
  });
  return <>{draw(rich(text))}</>;
}
