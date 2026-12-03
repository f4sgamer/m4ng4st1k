"use client";
import Image from "next/image";
import { useState } from "react";

const PALETTE = ["#b3152a", "#0b4f9e", "#00713d", "#5b2a86", "#2a2d30", "#006d77", "#8a1c5a"];

type Props = { title: string; number?: number; url?: string | null; sizes?: string; priority?: boolean; eager?: boolean; small?: boolean; out?: boolean; borrowed?: boolean };

/** Mağaza kapağı; yoksa veya yüklenemezse tipografik kapak. */
export function Cover({ title, number, url, sizes = "(max-width: 640px) 50vw, 240px", priority, eager, small, out, borrowed }: Props) {
  const [failed, setFailed] = useState(false);
  if (url && !failed) {
    const src = small && url.startsWith("/kapak/") ? url.replace(".webp", "-k.webp") : url;
    return (
      <div className="cover relative aspect-[2/3] w-full bg-card">
        <Image src={src} alt={`${title}${number ? ` ${number}. cilt` : ""} kapağı`} fill sizes={sizes} preload={priority} unoptimized={url.startsWith("/kapak/")} loading={priority ? undefined : eager ? "eager" : "lazy"} onError={() => setFailed(true)} className={`object-cover ${out ? "cover-off" : ""}`} />
        {borrowed && <span className="cover-num">{number ? `${number}. Cilt` : "Seri kapağı"}</span>}
        {out && <span className="cover-out">Stokta yok</span>}
      </div>
    );
  }
  const hash = [...title].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const back = PALETTE[hash % PALETTE.length];
  return (
    <div aria-hidden className="cover relative aspect-[2/3] w-full overflow-hidden" style={{ background: back }}>
      {out && <span className="cover-out">Stokta yok</span>}
      {number ? <span className="absolute right-[4%] bottom-[-6%] font-display leading-none font-bold text-white/20" style={{ fontSize: "70cqw" }}>{number}</span> : null}
      <span className="absolute inset-x-[8%] top-[7%] font-display leading-[1.1] font-bold text-white" style={{ fontSize: "13cqw" }}>{title}</span>
      {number ? <span className="absolute bottom-[6%] left-[8%] font-medium text-white" style={{ fontSize: "8cqw" }}>{number}. Cilt</span> : null}
    </div>
  );
}
