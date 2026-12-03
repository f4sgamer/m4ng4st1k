"use client";
import Link from "next/link";
import { useRef } from "react";
import { spineSize, spineStyle } from "@/lib/shelf";
import { useStage } from "./BookStage";

type Item = { title: string; name: string; tone: string | null; volumes: number };

/** Ana sayfadaki kitaplık kapısı: basınca kitaplığın içine girilir. */
export function EnterShelf({ rows, total }: { rows: Item[][]; total: number }) {
  const { enterShelf } = useStage();
  const ref = useRef<HTMLDivElement>(null);
  return (
    <Link href="/manga" className="group block" onClick={(e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      enterShelf(ref.current);
    }}>
      <div ref={ref} className="bookcase mini">
        {rows.map((r, i) => (
          <div key={i} className="mini-row" aria-hidden>
            {r.map((s) => {
              const { w, h } = spineSize(s), st = spineStyle(s);
              return <span key={s.title} className={`spine spine-${st.kind}`} style={{ width: `${(w * 0.86) / 16}rem`, height: `${(h * 0.66) / 16}rem`, "--tone": st.back, "--ink2": st.ink } as React.CSSProperties}><span className="spine-title">{s.name}</span></span>;
            })}
          </div>
        ))}
        </div>
      <div className="enter-label"><b>Tüm mangalar</b><span>{total} seri</span></div>
    </Link>
  );
}
