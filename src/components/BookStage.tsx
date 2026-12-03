"use client";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

export type Pull = { href: string; title: string; tone: string; cover: string | null; rect: { x: number; y: number; w: number; h: number } };
type Stage = { openBook: (p: Pull) => void; enterShelf: (from: HTMLElement | null) => void };

const Ctx = createContext<Stage>({ openBook: () => {}, enterShelf: () => {} });
export const useStage = () => useContext(Ctx);
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** p'nin a ile b arasındaki kısmı, yumuşak başlayıp yumuşak biter. */
const part = (p: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (p - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const STEPS = 48;
const frames = (f: (p: number) => string) => Array.from({ length: STEPS + 1 }, (_, i) => ({ transform: f(i / STEPS) }));

/** Ürün sayfasındaki kitabın yeri; library.css içindeki .book-stage ile aynı ölçüler. */
function bookSpot() {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const side = Math.min(6 * rem, Math.max(3 * rem, innerWidth * 0.04)), top = document.querySelector("header")!.offsetHeight;
  const w = Math.min(96 * rem, document.documentElement.clientWidth - 2 * side), room = innerHeight - 4.1 * rem - 2.5 * rem, h = Math.min(60 * rem, room);
  return { x: (document.documentElement.clientWidth - w) / 2, y: top + 1.1 * rem + (room - h) / 2, width: w, height: h };
}
const done = (a: Animation | undefined) => a?.finished.catch(() => undefined);

/** Yeni sayfadaki kitap çizilene kadar bekler. */
const whenBook = (href: string, ms: number) => new Promise<DOMRect | null>((res) => {
  const end = performance.now() + ms;
  const look = () => {
    const el = location.pathname === href ? document.querySelector(".book") : null;
    if (el) return res(el.getBoundingClientRect());
    if (performance.now() > end) return res(null);
    setTimeout(look, 30);
  };
  look();
});

/** Sayfalar arası geçiş sahnesi. Yerleşimde durduğu için sayfa değişirken de kopmaz. */
export function BookStage({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [pull, setPull] = useState<Pull | null>(null);
    const box = useRef<HTMLDivElement>(null);
  const lid = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  const openBook = useCallback((p: Pull) => {
    if (busy.current) return;
    if (calm() || innerWidth < 1024) return router.push(p.href);
    busy.current = true;
    router.prefetch(p.href);
    setPull(p);
  }, [router]);

  const enterShelf = useCallback((from: HTMLElement | null) => {
    if (busy.current) return;
    if (calm() || !from) return router.push("/manga");
    busy.current = true;
    router.prefetch("/manga");
    const r = from.getBoundingClientRect();
    const main = document.querySelector("main")!;
    const m = main.getBoundingClientRect();
    main.style.transformOrigin = `${r.x + r.width / 2 - m.x}px ${r.y + r.height / 2 - m.y}px`;
    main.classList.add("zooming");
    const k = Math.max(innerWidth / r.width, innerHeight / r.height) * 1.25;
    const a = main.animate([{ transform: "none" }, { transform: `scale(${k})` }], { duration: 520, easing: "cubic-bezier(.5,0,.8,.6)", fill: "forwards" });
    done(a)?.then(() => router.push("/manga"));
  }, [router]);

  // Raftan çık, kapağını dön, açılırken ekrana yaklaş ve ürün sayfasındaki kitabın tam üstüne otur.
  useEffect(() => {
    const el = box.current;
    if (!pull || !el) return;
    let live = true;
    const { rect } = pull;
    const h = Math.min(innerHeight * 0.62, 760), w = h * 0.68;
    el.style.width = `${w}px`; el.style.height = `${h}px`;
    const at = (x: number, y: number, ry: number, sx: number, sy = sx) => `translate3d(${x}px,${y}px,0) scale(${sx},${sy}) rotateY(${ry}deg)`;
    const s0 = rect.h / h, x0 = rect.x + rect.w, y0 = rect.y - (h - rect.h) / 2;
    const r = bookSpot();
    const x1 = r.x + r.width / 2, y1 = r.y + (r.height - h) / 2, sx1 = r.width / 2 / w, sy1 = r.height / h;
    const run = async () => {
      const head = document.querySelector("header")!.getBoundingClientRect().bottom;
      const L = rect.x, R = innerWidth - rect.x - rect.w;
      // Zemin kitabın yerinden iki yana açılır; sayfa onun arkasında değişir.
      const wipe = veil.current?.animate([{ clipPath: `inset(${head}px ${R}px 0 ${L}px)` }, { clipPath: `inset(${head}px 0 0 0)` }], { duration: 300, delay: 140, fill: "both", easing: "cubic-bezier(.4,0,.6,1)" });
      // Ekrandaki çizim geriden gelebilir: örtü kapandıktan biraz sonra sayfa değişir.
      done(wipe)?.then(() => setTimeout(() => { if (live) router.push(pull.href); }, 40));
      const ready = whenBook(pull.href, 9000);
      // Tek parça hareket: sırttan tutulup çekilir, önünü döner, yaklaşırken açılır.
      const move = el.animate(frames((p) => {
        const go = part(p, 0.12, 1), tug = part(p, 0, 0.16);
        return at(mix(x0, x1, go), mix(y0, y1, go) - 18 * tug * (1 - go), 90 * (1 - part(p, 0.1, 0.62)), mix(s0 * (1 + 0.06 * tug), sx1, go), mix(s0 * (1 + 0.06 * tug), sy1, go));
      }), { duration: 880, fill: "forwards" });
      lid.current?.animate(frames((p) => `rotateY(${-180 * part(p, 0.46, 1)}deg)`), { duration: 880, fill: "forwards" });
      await done(move);
      await ready;
    };
    run().finally(() => {
      if (live) { setPull(null); busy.current = false; }
    });
    return () => { live = false; };
  }, [pull, router]);

  useEffect(() => {
    const main = document.querySelector<HTMLElement>("main");
    if (!main?.classList.contains("zooming")) return;
    main.getAnimations().forEach((x) => x.cancel());
    main.style.transformOrigin = "";
    main.classList.remove("zooming");
    busy.current = false;
  }, [path]);

  const value = useMemo(() => ({ openBook, enterShelf }), [openBook, enterShelf]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {pull && (
        <div ref={root} aria-hidden className="fixed inset-0 z-50 overflow-hidden" style={{ perspective: "3400px" }}>
          <div ref={veil} className="pulled-veil" />
          <div ref={box} className="pulled" style={{ "--tone": pull.tone, "--thick": `${(pull.rect.w / pull.rect.h) * Math.min(innerHeight * 0.62, 760)}px` } as React.CSSProperties}>
            <div className="pulled-page" />
            <div ref={lid} className="pulled-lid">
              <div className="pulled-face grid place-items-center p-6 text-center font-display text-3xl font-bold" style={{ color: pull.tone === "#ffffff" ? "#111" : "#fff" }}>{pull.title}</div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {pull.cover && <img src={pull.cover} alt="" className="pulled-face" style={{ background: "none" }} onError={(e) => e.currentTarget.remove()} />}
              <div className="pulled-face pulled-inner" />
            </div>
            <div className="pulled-spine" style={pull.tone === "#ffffff" ? { color: "#111" } : undefined}><span>{pull.title}</span></div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}
