"use client";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { publishShelf, type FormState } from "@/app/hesap-islemleri";
import { hueOf, shortTitle, spineSize, spineStyle } from "@/lib/shelf";
import { SHELF_THEMES, type ShelfTheme } from "@/lib/shelf-prefs";

export type CardBook = { title: string; tone: string | null; volumes: number };
export type CardData = {
  heading: string;
  handle: string | null;
  owned: number;
  series: number;
  complete: number;
  levelTitle: string;
  level: number;
  badges: number;
  theme: ShelfTheme;
  books: CardBook[];
};

/** Bağlantıyı kopyala / WhatsApp / X / Telegram / cihazın paylaş menüsü. */
export function ShareLinks({ url, text, compact = false }: { url: string; text: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [native, setNative] = useState(false);
  useEffect(() => setNative(typeof navigator.share === "function"), []);
  const enc = encodeURIComponent;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      prompt("Bağlantıyı kopyala:", url);
    }
  };
  const cls = compact ? "share-btn share-sm" : "share-btn";
  return (
    <div className="flex flex-wrap gap-1.5">
      <button type="button" onClick={copy} className={cls}>
        {copied ? "✓ Kopyalandı" : "🔗 Bağlantıyı kopyala"}
      </button>
      <a className={`${cls} share-wa`} href={`https://wa.me/?text=${enc(`${text} ${url}`)}`} target="_blank" rel="noopener noreferrer">
        WhatsApp
      </a>
      <a className={`${cls} share-x`} href={`https://x.com/intent/post?text=${enc(text)}&url=${enc(url)}`} target="_blank" rel="noopener noreferrer">
        X
      </a>
      <a className={`${cls} share-tg`} href={`https://t.me/share/url?url=${enc(url)}&text=${enc(text)}`} target="_blank" rel="noopener noreferrer">
        Telegram
      </a>
      {native && (
        <button type="button" onClick={() => navigator.share({ text, url }).catch(() => {})} className={cls}>
          Diğer ↗
        </button>
      )}
    </div>
  );
}

/** Tarayıcıda, sayfanın kendi fontlarıyla Instagram hikâyesi (1080×1920) veya kare (1080×1080) raf kartı çizer. */
async function drawCard(canvas: HTMLCanvasElement, d: CardData, format: "story" | "square", siteHost: string) {
  const W = 1080;
  const H = format === "story" ? 1920 : 1080;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const css = getComputedStyle(document.documentElement);
  const display = css.getPropertyValue("--font-display-face").trim() || "Arial Black, sans-serif";
  const body = css.getPropertyValue("--font-body").trim() || "system-ui, sans-serif";
  await Promise.all([document.fonts.load(`80px ${display}`, "Kitaplığı ĞŞİ"), document.fonts.load(`800 40px ${body}`, "Kitaplığı ĞŞİ")]).catch(() => {});

  const { bg, ink, plank, accent } = SHELF_THEMES[d.theme].card;
  const dark = d.theme === "gece" || d.theme === "ceviz";

  // Zemin
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = dark ? "rgba(255,255,255,.06)" : "rgba(0,0,0,.05)";
  for (let y = 0; y < H; y += 28) for (let x = (y / 28) % 2 ? 14 : 0; x < W; x += 28) ctx.fillRect(x, y, 4, 4);

  // Çerçeve
  ctx.strokeStyle = ink;
  ctx.lineWidth = 14;
  ctx.strokeRect(28, 28, W - 56, H - 56);

  const pad = 80;
  let y = format === "story" ? 170 : 120;
  ctx.fillStyle = accent;
  ctx.fillRect(pad, y - 62, 250, 52);
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 30px ${body}`;
  ctx.textBaseline = "middle";
  ctx.fillText("MANGASTİK", pad + 22, y - 35);

  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = ink;
  const fit = (text: string, max: number, size: number, font: string) => {
    let s = size;
    ctx.font = `${s}px ${font}`;
    while (ctx.measureText(text).width > max && s > 30) ctx.font = `${(s -= 4)}px ${font}`;
    return s;
  };
  const hs = fit(d.heading, W - pad * 2, format === "story" ? 96 : 78, display);
  y += hs + 20;
  ctx.fillText(d.heading, pad, y);

  ctx.font = `700 36px ${body}`;
  y += 64;
  ctx.fillText(`Sv. ${d.level} · ${d.levelTitle} · ${d.badges} rozet`, pad, y);

  // İstatistik kutuları
  y += 50;
  const stats: [string, string][] = [
    [String(d.owned), "cilt"],
    [String(d.series), "seri"],
    [String(d.complete), "tam seri"],
  ];
  const bw = (W - pad * 2 - 40) / 3;
  stats.forEach(([n, l], i) => {
    const x = pad + i * (bw + 20);
    ctx.fillStyle = dark ? "rgba(255,255,255,.08)" : "rgba(255,255,255,.85)";
    ctx.fillRect(x, y, bw, 150);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 6;
    ctx.strokeRect(x, y, bw, 150);
    ctx.fillStyle = i === 0 ? accent : ink;
    ctx.font = `80px ${display}`;
    ctx.fillText(n, x + 26, y + 92);
    ctx.fillStyle = ink;
    ctx.font = `800 30px ${body}`;
    ctx.fillText(l, x + 28, y + 132);
  });
  y += 200;

  // Raflar: gökkuşağı sırasıyla sırtlar. Az kitapta sırtlar büyür, kart boş kalmaz.
  const books = [...d.books].sort((a, b) => hueOf(a) - hueOf(b));
  const footer = format === "story" ? 250 : 150;
  const area = H - y - footer;
  const inner = W - pad * 2 - 20;
  const rowsFor = (k: number) => {
    let rows = 1, x = 0;
    for (const b of books) {
      const sw = Math.round(spineSize(b).w * k) + 6;
      if (x + sw > inner) { rows++; x = 0; }
      x += sw;
    }
    return rows;
  };
  let scale = 1.2;
  for (const k of [3, 2.6, 2.3, 2, 1.75, 1.55, 1.4, 1.2]) {
    const rowH = Math.round(230 * k * 0.82);
    if (rowsFor(k) * (rowH + 40) <= area) { scale = k; break; }
  }
  const rowH = Math.round(230 * scale * 0.82);
  const rows = Math.max(1, Math.floor(area / (rowH + 40)));
  const usedH = Math.min(rows, rowsFor(scale)) * (rowH + 40);
  y += Math.max(0, Math.round((area - usedH) / 2) - 20);
  let bi = 0;
  for (let r = 0; r < rows; r++) {
    const base = y + r * (rowH + 40) + rowH;
    let x = pad + 10;
    while (bi < books.length) {
      const b = books[bi];
      const { w, h } = spineSize(b);
      const sw = Math.round(w * scale);
      const sh = Math.min(rowH - 6, Math.round(h * scale * 0.8));
      if (x + sw > W - pad - 10) break;
      const st = spineStyle(b);
      ctx.fillStyle = st.back;
      ctx.fillRect(x, base - sh, sw, sh);
      ctx.strokeStyle = "rgba(21,21,43,.55)";
      ctx.lineWidth = 3;
      ctx.strokeRect(x, base - sh, sw, sh);
      const g = ctx.createLinearGradient(x, 0, x + sw, 0);
      g.addColorStop(0, "rgba(255,255,255,.2)");
      g.addColorStop(0.2, "rgba(255,255,255,0)");
      g.addColorStop(0.8, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,.25)");
      ctx.fillStyle = g;
      ctx.fillRect(x, base - sh, sw, sh);
      const capH = Math.round(18 * scale);
      if (st.kind === "cap") {
        ctx.fillStyle = st.ink;
        ctx.fillRect(x, base - sh, sw, capH);
      } else if (st.kind === "foot") {
        ctx.fillStyle = st.ink;
        ctx.fillRect(x, base - capH * 1.2, sw, capH * 1.2);
      }
      ctx.save();
      ctx.translate(x + sw / 2, base - sh + capH + 16);
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = st.ink;
      ctx.font = `700 ${Math.min(Math.round(16 * scale), Math.round(sw * 0.42))}px ${body}`;
      ctx.textBaseline = "middle";
      let name = shortTitle(b.title);
      while (ctx.measureText(name).width > sh - capH * 2.4 - 20 && name.length > 2) name = name.slice(0, -2) + "…";
      ctx.fillText(name, 0, 0);
      ctx.restore();
      x += sw + 6;
      bi++;
    }
    // Raf tahtası
    ctx.fillStyle = plank;
    ctx.fillRect(pad - 10, base, W - pad * 2 + 20, 26);
    ctx.fillStyle = "rgba(0,0,0,.28)";
    ctx.fillRect(pad - 10, base + 26, W - pad * 2 + 20, 10);
    if (bi >= books.length) break;
  }
  if (bi < books.length) {
    ctx.fillStyle = ink;
    ctx.font = `800 32px ${body}`;
    ctx.fillText(`+ ${books.length - bi} seri daha`, pad, H - footer + 40);
  }

  // Alt bilgi
  const fh = format === "story" ? 162 : 92;
  ctx.fillStyle = ink;
  ctx.fillRect(28, H - 28 - fh, W - 56, fh);
  ctx.fillStyle = dark ? bg : "#ffd400";
  ctx.font = `800 ${format === "story" ? 44 : 36}px ${body}`;
  ctx.textBaseline = "middle";
  const link = d.handle ? `${siteHost}/raf/${d.handle}` : siteHost;
  ctx.fillText(link, pad, H - 28 - fh + (format === "story" ? 56 : fh / 2));
  if (format === "story") {
    ctx.fillStyle = dark ? bg : "#ffffff";
    ctx.font = `700 30px ${body}`;
    ctx.fillText("Sen de manga rafını kur, birbirimizin rafını takip edelim!", pad, H - 28 - fh + 116);
  }
}

/**
 * Raf sahibinin paylaşım paneli: rafı tek tıkla yayına alma, bağlantı paylaşma,
 * görüntülenme/takipçi sayısı ve hikâye/kare raf kartı oluşturup indirme ya da paylaşma.
 */
export function ShelfShare({
  handle,
  isPublic,
  views,
  followers,
  siteUrl,
  card,
}: {
  handle: string | null;
  isPublic: boolean;
  views: number;
  followers: number;
  siteUrl: string;
  card: CardData;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState<FormState, FormData>(publishShelf, {});
  const [format, setFormat] = useState<"story" | "square" | null>(null);
  const [img, setImg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const host = siteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const url = handle ? `${siteUrl.replace(/\/$/, "")}/raf/${handle}` : siteUrl;
  const text = `Manga kitaplığıma göz at: ${card.owned} cilt, ${card.series} seri 📚`;

  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);

  useEffect(() => {
    if (!format || !canvasRef.current) return;
    let live = true;
    setBusy(true);
    drawCard(canvasRef.current, card, format, host)
      .then(() => live && setImg(canvasRef.current!.toDataURL("image/png")))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [format, card, host]);

  const shareImage = async () => {
    const c = canvasRef.current;
    if (!c) return;
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
    if (!blob) return;
    const file = new File([blob], `mangastik-raf-${format}.png`, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text: `${text} ${isPublic ? url : ""}`.trim() }).catch(() => {});
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };

  return (
    <div className="share-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold tracking-wide uppercase opacity-75">Rafını paylaş</p>
          <h3 className="font-display text-xl leading-tight">
            {isPublic ? "Rafın yayında — herkese göster!" : "Rafın şu an sadece sana açık"}
          </h3>
        </div>
        {isPublic && (
          <div className="flex gap-2 text-xs font-extrabold">
            <span className="share-stat">👁 {views.toLocaleString("tr-TR")} görüntülenme</span>
            <span className="share-stat">💌 {followers} takipçi</span>
          </div>
        )}
      </div>

      {isPublic ? (
        <div className="mt-3 space-y-3">
          <div className="flex items-center gap-2 border-2 border-(--glass-border) bg-(--c-card-solid) px-3 py-2 font-mono text-sm">
            <span className="min-w-0 flex-1 truncate">{url}</span>
          </div>
          <ShareLinks url={url} text={text} />
        </div>
      ) : (
        <form action={action} className="mt-3 space-y-2.5">
          <ul className="grid gap-1 text-xs font-semibold sm:grid-cols-3">
            <li>✓ Arkadaşların rafını gezsin, notlarını okusun</li>
            <li>✓ Takipçi kazan, "Vitrin Sahibi" rozetini al</li>
            <li>✓ Raf uyumu: kimin zevki seninkine benziyor?</li>
          </ul>
          <div className="flex flex-wrap gap-2">
            {!handle && (
              <label className="flex min-w-0 flex-1 items-center border-2 border-(--glass-border) bg-(--c-card-solid) pl-3 text-sm font-bold sm:max-w-xs">
                <span className="text-muted">/raf/</span>
                <input name="handle" required pattern="[a-z0-9_\-]{3,24}" maxLength={24} placeholder="kullanici_adin" className="min-w-0 flex-1 bg-transparent px-1 py-2 outline-none" />
              </label>
            )}
            <button type="submit" disabled={pending} className="btn-primary text-sm">
              {pending ? "Yayınlanıyor…" : "🚀 Rafımı yayınla"}
            </button>
          </div>
          {state.error && <p className="text-sm font-bold text-price">{state.error}</p>}
          {state.ok && <p className="text-sm font-bold text-accent2">{state.ok}</p>}
        </form>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t-2 border-(--c-line) pt-3">
        <span className="mr-1 text-xs font-extrabold">Raf kartı oluştur:</span>
        <button type="button" onClick={() => setFormat("story")} className="glass-btn !min-h-9 text-xs">
          📱 Hikâye (9:16)
        </button>
        <button type="button" onClick={() => setFormat("square")} className="glass-btn !min-h-9 text-xs">
          ⬛ Kare gönderi
        </button>
        <span className="text-[11px] text-muted">Instagram, WhatsApp durumu ve X için hazır görsel</span>
      </div>

      {format && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-4" onClick={() => setFormat(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Raf kartı"
            className="flex max-h-full w-full max-w-sm flex-col gap-3 border-[3px] border-(--glass-border) bg-(--c-card-solid) p-4 text-(--c-text)"
            onClick={(e) => e.stopPropagation()}
          >
            <canvas ref={canvasRef} className="hidden" />
            <div className="card-preview" style={{ aspectRatio: format === "story" ? "9 / 16" : "1 / 1" }}>
              {img && !busy ? <img src={img} alt="Raf kartı önizlemesi" className="h-full w-full object-contain" /> : <span className="text-sm font-bold">Kart çiziliyor…</span>}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={shareImage} disabled={busy} className="btn-primary flex-1 text-sm">
                Paylaş / İndir
              </button>
              <button type="button" onClick={() => setFormat(format === "story" ? "square" : "story")} className="glass-btn text-sm">
                {format === "story" ? "Kare" : "Hikâye"}
              </button>
              <button type="button" onClick={() => setFormat(null)} className="glass-btn text-sm">
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
