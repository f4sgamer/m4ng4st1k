"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { NextRead } from "@/lib/mine";
import { volumeShort } from "@/lib/text";
import { Cover } from "../Cover";
import { sendOp } from "./api";

/** Her seride sıradaki okunmamış cilt. "Okudum" deyince kapağa damga vurulur, yerine bir sonraki cilt gelir. */
export function ContinueReading({ items }: { items: NextRead[] }) {
  const router = useRouter();
  const [stamped, setStamped] = useState<Set<number>>(new Set());
  const [err, setErr] = useState<string | null>(null);
  if (!items.length) return null;
  const started = items.some((i) => i.readCount > 0);

  const done = async (it: NextRead) => {
    setErr(null);
    setStamped((p) => new Set(p).add(it.volumeId));
    // Damga animasyonu görülsün diye liste, yanıt gelse bile en az bu kadar bekler.
    const [e] = await Promise.all([sendOp({ op: "read", volumeId: it.volumeId, on: true }), new Promise((r) => setTimeout(r, 650))]);
    if (e) {
      setErr(e);
      setStamped((p) => {
        const n = new Set(p);
        n.delete(it.volumeId);
        return n;
      });
      return;
    }
    router.refresh();
  };

  return (
    <section aria-labelledby="okuma-devam">
      <h2 id="okuma-devam" className="mag-section-h2 mb-3">{started ? "Okumaya devam et" : "Okumaya başla"}</h2>
      {err && <p role="alert" className="mb-2 text-sm font-bold text-price">{err}</p>}
      <ul className="next-row no-scrollbar">
        {items.map((it) => {
          const on = stamped.has(it.volumeId);
          return (
            <li key={it.volumeId} className="next-card">
              <Link href={`/manga/${it.slug}`} prefetch={false} className="next-cover" aria-label={`${it.title} ${volumeShort(it.number, it.label)}`}>
                <Cover title={it.title} number={it.number} url={it.cover} fillContainer small compact sizes="72px" />
                {on && <span className="stamp" aria-hidden>Okundu</span>}
              </Link>
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="truncate text-sm font-extrabold">{it.title.split(" / ")[0]}</p>
                <p className="text-xs font-semibold text-muted">{volumeShort(it.number, it.label)}</p>
                <div className="read-bar mt-2" role="img" aria-label={`${it.owned} cildin ${it.readCount} tanesi okundu`}>
                  <i style={{ transform: `scaleX(${(it.readCount + (on ? 1 : 0)) / it.owned})` }} />
                </div>
                <p className="mt-1 text-[11px] font-bold text-muted">{it.readCount + (on ? 1 : 0)} / {it.owned} okundu</p>
                <button type="button" disabled={on} onClick={() => void done(it)} className="glass-btn mt-auto !min-h-9 w-full text-xs">
                  Okudum
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
