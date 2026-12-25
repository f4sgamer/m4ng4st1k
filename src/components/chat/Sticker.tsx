import { STICKERS, type Sticker as S } from "@/lib/chat-shared";

/** 24 köşeli çizgi roman patlaması */
const BURST = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
  const r = i % 2 ? 0.76 : i % 4 ? 1 : 0.92;
  return `${(100 + Math.cos(a) * 96 * r).toFixed(1)},${(75 + Math.sin(a) * 71 * r).toFixed(1)}`;
}).join(" ");

/** Yazıyı en çok iki satıra böler. */
function lines(t: string): string[] {
  if (t.length <= 8 || !t.includes(" ")) return [t];
  const w = t.split(" ");
  let best = 1;
  for (let i = 1; i < w.length; i++) {
    const d = (k: number) => Math.abs(w.slice(0, k).join(" ").length - w.slice(k).join(" ").length);
    if (d(i) < d(best)) best = i;
  }
  return [w.slice(0, best).join(" "), w.slice(best).join(" ")];
}

const INK = "#15152b";

/** Sitenin kendi çizgi roman çıkartmaları: dosya indirilmez, SVG olarak çizilir. */
export function Sticker({ id, still = false }: { id: string; still?: boolean }) {
  const s: S | undefined = STICKERS.find((x) => x.id === id);
  if (!s) return null;
  const ls = lines(s.text);
  const longest = Math.max(...ls.map((l) => l.length));
  const size = Math.min(34, Math.floor((s.shape === "patlama" ? 138 : 156) / (longest * 0.74)));
  return (
    <svg viewBox="0 0 200 150" role="img" aria-label={`Çıkartma: ${s.text}`} className={`ch-stk ${still ? "" : `ch-stk-${s.anim}`}`}>
      {s.shape === "patlama" && <polygon points={BURST} fill={s.bg} stroke={INK} strokeWidth="4" strokeLinejoin="round" />}
      {s.shape === "bulut" && <path d="M46 122c-24 2-38-15-32-33-13-13-6-36 14-38C31 25 60 15 80 27c17-18 50-15 60 5 24-4 43 14 38 35 16 14 8 41-15 43-8 17-32 21-46 11-18 14-55 15-71 1Z" fill={s.bg} stroke={INK} strokeWidth="4" strokeLinejoin="round" />}
      {s.shape === "balon" && <path d="M34 18h132c14 0 24 10 24 24v52c0 14-10 24-24 24H84l-28 24 4-24H34c-14 0-24-10-24-24V42c0-14 10-24 24-24Z" fill={s.bg} stroke={INK} strokeWidth="4" strokeLinejoin="round" />}
      {s.shape === "damga" && (
        <g transform="rotate(-7 100 75)">
          <rect x="10" y="26" width="180" height="98" rx="10" fill={s.bg} stroke={s.ink} strokeWidth="6" />
          <rect x="19" y="35" width="162" height="80" rx="5" fill="none" stroke={s.ink} strokeWidth="2" />
        </g>
      )}
      <g transform={s.shape === "damga" ? "rotate(-7 100 75)" : s.shape === "patlama" ? "rotate(-5 100 75)" : undefined}>
        {ls.map((l, i) => (
          <text key={l} x="100" y={(s.shape === "balon" ? 68 : 75) + (i - (ls.length - 1) / 2) * size * 1.08} fill={s.ink} fontSize={size} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: "var(--font-display)" }}>
            {l}
          </text>
        ))}
      </g>
      <text x="168" y="126" fontSize="34" textAnchor="middle" dominantBaseline="central">{s.emoji}</text>
    </svg>
  );
}
