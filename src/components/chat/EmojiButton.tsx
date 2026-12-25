"use client";
import { Smile } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { flushSync } from "react-dom";
import { Overlay } from "./Overlay";

const EmojiGrid = dynamic(() => import("./Pickers").then((m) => m.EmojiGrid), { ssr: false });

/** Herhangi bir metin kutusuna emoji ekleyen düğme. Kutu React ile yönetiliyorsa `onInsert` yeni metni alır. */
export function EmojiButton({ area, onInsert }: { area: React.RefObject<HTMLTextAreaElement | null>; onInsert?: (v: string) => void }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const put = (e: string) => {
    const el = area.current;
    if (!el) return setAt(null);
    const pos = el.selectionEnd ?? el.value.length;
    const v = el.value.slice(0, pos) + e + el.value.slice(pos);
    // Pencere hemen kapanır ki ardından basılan Enter düğmeye değil metin kutusuna gitsin.
    flushSync(() => { setAt(null); onInsert?.(v); });
    if (!onInsert) el.value = v;
    el.focus();
    el.setSelectionRange(pos + e.length, pos + e.length);
  };
  return (
    <>
      <button type="button" className="ch-ic" aria-label="Emoji ekle" title="Emoji ekle" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAt({ x: r.left, y: r.top - 340 }); }}><Smile /></button>
      {at && <Overlay title="Emoji" at={at} onClose={() => setAt(null)}><EmojiGrid onPick={put} /></Overlay>}
    </>
  );
}
