import type { ShelfTheme } from "@/lib/shelf-prefs";

/** Raf arasına konan küçük süs eşyaları (biblo). Tamamen özgün, basit SVG çizimler. */
export const DECOR_KINDS = ["plant", "cat", "candle", "daruma", "cactus", "lamp", "bookend", "globe"] as const;
export type DecorKind = (typeof DECOR_KINDS)[number];

const DECOR_LABEL: Record<DecorKind, string> = {
  plant: "Saksı bitkisi",
  cat: "Uyuyan kedi",
  candle: "Mum",
  daruma: "Dilek bebeği",
  cactus: "Kaktüs",
  lamp: "Masa lambası",
  bookend: "Kitap desteği",
  globe: "Kar küresi",
};

export function ShelfDecor({ kind }: { kind: DecorKind }) {
  return (
    <span className={`shelf-decor decor-${kind}`} title={DECOR_LABEL[kind]} aria-hidden>
      <svg viewBox="0 0 64 96" className="h-full w-full">{DECOR_SVG[kind]}</svg>
    </span>
  );
}

const DECOR_SVG: Record<DecorKind, React.ReactNode> = {
  plant: (
    <>
      <path d="M32 58C20 50 12 38 14 24c10 4 16 14 18 28 2-16 8-28 20-34 2 16-6 30-20 40z" fill="#2f9e44" stroke="#14532d" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M32 58c-4-10-14-16-24-14 2 9 12 14 24 14z" fill="#51cf66" stroke="#14532d" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M18 60h28l-4 32H22z" fill="#e8590c" stroke="#7c2d12" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M16 58h32v7H16z" fill="#fd7e14" stroke="#7c2d12" strokeWidth="2.5" strokeLinejoin="round" />
    </>
  ),
  cat: (
    <>
      <path d="M10 92c0-18 6-30 20-32-4-6-4-14 0-20l4 6h8l4-6c4 6 4 14 0 20 12 4 14 18 12 32z" fill="#343a40" stroke="#15152b" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M52 92c8 0 10-8 6-14" fill="none" stroke="#343a40" strokeWidth="5" strokeLinecap="round" />
      <path d="M31 52q3 2 6 0M41 52q3 2 6 0" fill="none" stroke="#ffd43b" strokeWidth="2" strokeLinecap="round" />
      <circle cx="39" cy="57" r="1.6" fill="#ff8787" />
    </>
  ),
  candle: (
    <>
      <path className="flame" d="M32 18c-6 8-6 14 0 18 6-4 6-10 0-18z" fill="#ffd43b" stroke="#e8590c" strokeWidth="2" />
      <path d="M31 36h2v6h-2z" fill="#15152b" />
      <rect x="22" y="42" width="20" height="44" rx="3" fill="#fff4e6" stroke="#7c2d12" strokeWidth="2.5" />
      <path d="M22 50c4 3 6-2 10 2s6-1 10 1" fill="none" stroke="#ffd8a8" strokeWidth="2.5" />
      <ellipse cx="32" cy="88" rx="18" ry="4" fill="#adb5bd" stroke="#495057" strokeWidth="2" />
    </>
  ),
  daruma: (
    <>
      <path d="M32 34c16 0 24 14 24 30 0 16-10 26-24 26S8 80 8 64c0-16 8-30 24-30z" fill="#e03131" stroke="#15152b" strokeWidth="2.5" />
      <ellipse cx="32" cy="58" rx="13" ry="12" fill="#fff5f5" stroke="#15152b" strokeWidth="2" />
      <circle cx="27" cy="57" r="3.2" fill="#15152b" />
      <circle cx="37" cy="57" r="3.2" fill="none" stroke="#15152b" strokeWidth="1.6" />
      <path d="M20 78q12 8 24 0" fill="none" stroke="#ffd43b" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  cactus: (
    <>
      <path d="M26 66V34a6 6 0 0 1 12 0v32z" fill="#40c057" stroke="#14532d" strokeWidth="2.5" />
      <path d="M26 54h-6a4 4 0 0 1-4-4v-8a3 3 0 0 1 6 0v6h4M38 48h5v-9a3 3 0 0 1 6 0v11a4 4 0 0 1-4 4h-7" fill="#40c057" stroke="#14532d" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="32" cy="27" r="4" fill="#f06595" stroke="#a61e4d" strokeWidth="2" />
      <path d="M18 66h28l-3 26H21z" fill="#fab005" stroke="#7c2d12" strokeWidth="2.5" strokeLinejoin="round" />
    </>
  ),
  lamp: (
    <>
      <path className="lamp-glow" d="M8 46h48L32 96z" fill="#fff3bf" opacity=".35" />
      <path d="M16 46l8-24h16l8 24z" fill="#1c7ed6" stroke="#15152b" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M32 46v38" stroke="#15152b" strokeWidth="3" />
      <ellipse cx="32" cy="88" rx="14" ry="4" fill="#495057" stroke="#15152b" strokeWidth="2.5" />
    </>
  ),
  bookend: (
    <>
      <path d="M14 92V40h10v40h26v12z" fill="#495057" stroke="#15152b" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="19" cy="34" r="8" fill="#ffd43b" stroke="#15152b" strokeWidth="2.5" />
    </>
  ),
  globe: (
    <>
      <circle cx="32" cy="50" r="22" fill="#d0ebff" fillOpacity=".75" stroke="#15152b" strokeWidth="2.5" />
      <path d="M22 60h20v-6l-4-4-3 3-4-6-4 6-5-2z" fill="#fff" stroke="#15152b" strokeWidth="1.5" />
      <circle className="snow" cx="24" cy="40" r="1.5" fill="#fff" />
      <circle className="snow" cx="38" cy="36" r="1.5" fill="#fff" />
      <circle className="snow" cx="32" cy="44" r="1.2" fill="#fff" />
      <path d="M14 72h36l4 20H10z" fill="#862e9c" stroke="#15152b" strokeWidth="2.5" strokeLinejoin="round" />
    </>
  ),
};

const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Rafta süsün nereye düşeceği: deterministik, her rafta en fazla iki tane. */
export function decorSlots(shelfId: string, count: number): Map<number, DecorKind> {
  const out = new Map<number, DecorKind>();
  if (count < 2) return out;
  const h = hash(shelfId);
  const first = 1 + (h % Math.max(1, Math.min(count - 1, 6)));
  out.set(first, DECOR_KINDS[h % DECOR_KINDS.length]);
  if (count > 12) {
    const second = Math.min(count - 1, first + 6 + ((h >>> 4) % 6));
    out.set(second, DECOR_KINDS[(h >>> 3) % DECOR_KINDS.length]);
  }
  return out;
}

/** Temaya göre ortam animasyonu: sakura yaprakları, ateş böcekleri, kabarcıklar, toz zerreleri. */
export function ShelfAmbient({ theme }: { theme: ShelfTheme }) {
  const kind = theme === "sakura" ? "petal" : theme === "gece" ? "firefly" : theme === "okyanus" ? "bubble" : theme === "ceviz" || theme === "mese" ? "dust" : null;
  if (!kind) return null;
  const n = kind === "dust" ? 10 : 14;
  return (
    <div className={`shelf-ambient amb-${kind}`} aria-hidden>
      {Array.from({ length: n }, (_, i) => {
        const h = hash(`${kind}${i}`);
        return (
          <span
            key={i}
            style={
              {
                "--x": `${(h % 1000) / 10}%`,
                "--d": `${7 + ((h >>> 5) % 9)}s`,
                "--t": `-${(h >>> 9) % 12}s`,
                "--s": `${0.6 + ((h >>> 13) % 7) / 10}`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
}

/** Başarı anlarında kısa konfeti patlaması. */
export function Confetti({ pieces = 26 }: { pieces?: number }) {
  const colors = ["#e1002d", "#ffd400", "#0b4f9e", "#00713d", "#ff3ea5", "#38f6ff"];
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: pieces }, (_, i) => {
        const h = hash(`c${i}`);
        return (
          <span
            key={i}
            style={
              {
                "--dx": `${((h % 200) - 100) * 1.6}px`,
                "--dy": `${-60 - ((h >>> 4) % 140)}px`,
                "--r": `${(h >>> 7) % 720}deg`,
                "--c": colors[i % colors.length],
                "--delay": `${(i % 6) * 25}ms`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
}
