"use client";
import Image from "next/image";
import { useState } from "react";

const PALETTE = [
  "#b3152a",
  "#0b4f9e",
  "#00713d",
  "#5b2a86",
  "#1e2038",
  "#006d77",
  "#8a1c5a",
  "#b45309",
  "#1d4ed8",
  "#991b1b",
  "#3f6212",
];

type Props = {
  title: string;
  number?: number;
  url?: string | null;
  sizes?: string;
  priority?: boolean;
  eager?: boolean;
  small?: boolean;
  out?: boolean;
  /** Stok durumu kartın yazısında zaten varsa kapak yalnızca soluklaşır, üstüne tekrar yazılmaz. */
  hideOut?: boolean;
  borrowed?: boolean;
  fillContainer?: boolean;
  objectPosition?: string;
  compact?: boolean;
};

/** Mağaza kapağı; yoksa veya yüklenemezse tipografik kapak. */
export function Cover({
  title,
  number,
  url,
  sizes = "(max-width: 640px) 50vw, 240px",
  priority,
  eager,
  small,
  out,
  hideOut,
  borrowed,
  fillContainer,
  objectPosition,
  compact,
}: Props) {
  const [failed, setFailed] = useState(false);
  const boxCls = fillContainer ? "cover relative h-full w-full" : "cover relative aspect-[2/3] w-full";

  if (url && !failed) {
    const src = small && url.startsWith("/kapak/") ? url.replace(".webp", "-k.webp") : url;
    return (
      <div className={`${boxCls} bg-card`}>
        <Image
          src={src}
          alt={`${title}${number ? ` ${number}. cilt` : ""} kapağı`}
          fill
          sizes={sizes}
          preload={priority}
          unoptimized={url.startsWith("/kapak/") || url.startsWith("https://s4.anilist.co/")}
          loading={priority ? undefined : eager ? "eager" : "lazy"}
          onError={() => setFailed(true)}
          style={objectPosition ? { objectPosition } : undefined}
          className={`object-cover ${out ? "cover-off" : ""}`}
        />
        {borrowed && !compact && <span className="cover-num">{number ? `${number}. Cilt` : "Seri kapağı"}</span>}
        {out && !compact && !hideOut && <span className="cover-out">Stokta yok</span>}
      </div>
    );
  }
  const hash = [...title].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const back = PALETTE[hash % PALETTE.length];
  return (
    <div aria-hidden className={`${boxCls} cover-fb overflow-hidden`} style={{ background: back }}>
      {out && !compact && !hideOut && <span className="cover-out">Stokta yok</span>}
      {number ? (
        <span
          className="absolute right-[4%] bottom-[-8%] font-display leading-none text-white/22 select-none"
          style={{ fontSize: compact ? "58cqw" : "66cqw" }}
        >
          {number}
        </span>
      ) : null}
      <span
        className="cover-fb-title absolute inset-x-[8%] top-[8%] font-display leading-[1.08] text-white"
        style={{ fontSize: compact ? "14.5cqw" : "12.5cqw" }}
      >
        {compact ? title.slice(0, 24) : title}
      </span>
      {number && !compact && (!out || hideOut) ? (
        <span className="cover-fb-sub absolute bottom-[6%] left-[8%] font-bold text-white" style={{ fontSize: "8.5cqw" }}>
          {number}. Cilt
        </span>
      ) : null}
    </div>
  );
}
