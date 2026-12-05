"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BUILTIN_STICKERS,
  NOTE_COLORS,
  NOTE_FONTS,
  PAPER_TONES,
  type BookNoteDoc,
  type NoteFont,
  type NoteItem,
  type PaperTone,
  type StickerId,
} from "@/lib/notes-shared";
import { Cover } from "./Cover";

export type NotebookBook = {
  id: number;
  slug: string;
  title: string;
  name: string;
  author: string | null;
  publisher: string;
  volumes: number;
  coverUrl: string | null;
};

const STICKER_LABELS: Record<StickerId, string> = {
  star: "Yıldız",
  heart: "Kalp",
  coffee: "Kahve",
  bookmark: "Ayraç",
  bubble: "Konuşma",
  sparkle: "Parıltı",
  paw: "Pati",
  stamp: "Mühür",
  flower: "Çiçek",
  moon: "Ay",
};

function StickerSvg({ id }: { id: StickerId }) {
  switch (id) {
    case "star":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full drop-shadow-sm" aria-hidden>
          <path d="M32 6l7.8 16.4L58 25l-13.2 12.6L48 56 32 47.2 16 56l3.2-18.4L6 25l18.2-2.6z" fill="#f5b942" stroke="#92400e" strokeWidth="3" strokeLinejoin="round" />
        </svg>
      );
    case "heart":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full drop-shadow-sm" aria-hidden>
          <path d="M32 54S10 40.4 10 23.5A12.5 12.5 0 0 1 32 15a12.5 12.5 0 0 1 22 8.5C54 40.4 32 54 32 54z" fill="#e11d48" stroke="#881337" strokeWidth="3" strokeLinejoin="round" />
        </svg>
      );
    case "coffee":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full drop-shadow-sm" aria-hidden>
          <path d="M12 24h30v17a13 13 0 0 1-13 13h-4a13 13 0 0 1-13-13V24z" fill="#fff7ed" stroke="#7c2d12" strokeWidth="3" />
          <path d="M42 28h5a7 7 0 0 1 0 14h-5" fill="none" stroke="#7c2d12" strokeWidth="3" />
          <path d="M15 30h24v9a10 10 0 0 1-10 10h-4a10 10 0 0 1-10-10v-9z" fill="#9a3412" opacity=".75" />
          <path d="M21 17c0-3 3-3 3-6m8 6c0-3 3-3 3-6" fill="none" stroke="#a16207" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case "bookmark":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full drop-shadow-sm" aria-hidden>
          <path d="M18 8h28a4 4 0 0 1 4 4v44l-18-11-18 11V12a4 4 0 0 1 4-4z" fill="#b91c1c" stroke="#7f1d1d" strokeWidth="3" strokeLinejoin="round" />
          <circle cx="32" cy="22" r="5" fill="#fef3c7" />
        </svg>
      );
    case "bubble":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full drop-shadow-sm" aria-hidden>
          <path d="M10 18a8 8 0 0 1 8-8h28a8 8 0 0 1 8 8v20a8 8 0 0 1-8 8H28l-11 9v-9h-1a6 6 0 0 1-6-6V18z" fill="#fffdfa" stroke="#1c1917" strokeWidth="3" strokeLinejoin="round" />
          <path d="M22 26h20M22 34h12" stroke="#1c1917" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case "sparkle":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full drop-shadow-sm" aria-hidden>
          <path d="M32 6l5 19 19 5-19 5-5 19-5-19-19-5 19-5z" fill="#fbbf24" stroke="#b45309" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="50" cy="14" r="4" fill="#fde68a" />
          <circle cx="14" cy="48" r="3" fill="#fde68a" />
        </svg>
      );
    case "paw":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full drop-shadow-sm" aria-hidden>
          <ellipse cx="32" cy="41" rx="14" ry="11" fill="#d97706" stroke="#78350f" strokeWidth="2.5" />
          <circle cx="15" cy="26" r="6" fill="#d97706" stroke="#78350f" strokeWidth="2.5" />
          <circle cx="26" cy="18" r="6" fill="#d97706" stroke="#78350f" strokeWidth="2.5" />
          <circle cx="38" cy="18" r="6" fill="#d97706" stroke="#78350f" strokeWidth="2.5" />
          <circle cx="49" cy="26" r="6" fill="#d97706" stroke="#78350f" strokeWidth="2.5" />
        </svg>
      );
    case "stamp":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full drop-shadow-sm" aria-hidden>
          <circle cx="32" cy="32" r="24" fill="rgba(185,28,28,0.12)" stroke="#b91c1c" strokeWidth="3.5" strokeDasharray="5 3" />
          <circle cx="32" cy="32" r="18" fill="none" stroke="#b91c1c" strokeWidth="2" />
          <text x="32" y="36" textAnchor="middle" fill="#b91c1c" fontSize="11" fontWeight="800">OKUNDU</text>
        </svg>
      );
    case "flower":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full drop-shadow-sm" aria-hidden>
          <g fill="#f472b6" stroke="#9d174d" strokeWidth="2.5">
            <circle cx="32" cy="16" r="9" />
            <circle cx="46" cy="26" r="9" />
            <circle cx="41" cy="43" r="9" />
            <circle cx="23" cy="43" r="9" />
            <circle cx="18" cy="26" r="9" />
          </g>
          <circle cx="32" cy="32" r="8" fill="#fef08a" stroke="#ca8a04" strokeWidth="2.5" />
        </svg>
      );
    case "moon":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full drop-shadow-sm" aria-hidden>
          <path d="M41 12a22 22 0 1 0 11 36A18 18 0 1 1 41 12z" fill="#6366f1" stroke="#312e81" strokeWidth="3" strokeLinejoin="round" />
          <circle cx="46" cy="20" r="3" fill="#fde047" />
        </svg>
      );
  }
}

/** Kullanıcının yüklediği çıkartma görselini tarayıcıda kompakt WebP/JPEG DataURL'e çevirir. */
async function compressImageToDataUrl(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return null;
  const maxDim = 240;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(24, Math.round(bitmap.width * scale));
  const h = Math.max(24, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  let url = canvas.toDataURL("image/webp", 0.78);
  if (!url.startsWith("data:image/webp")) url = canvas.toDataURL("image/jpeg", 0.8);
  if (url.length > 135_000) url = canvas.toDataURL("image/jpeg", 0.55);
  return url.length <= 138_000 ? url : null;
}

const uid = () => `n-${Math.random().toString(36).slice(2, 9)}`;

/**
 * Kişisel kitaplıktan bir seriye tıklandığında açılan özel not defteri / scrapbook.
 * Yazı ekleme, font ve boyut değiştirme, sürükle-bırak konumlandırma, çıkartma ve görsel ekleme destekler.
 */
export function PersonalNotebook({
  book,
  readOnly = false,
  publicHandle,
  onClose,
  onSaved,
}: {
  book: NotebookBook;
  readOnly?: boolean;
  publicHandle?: string;
  onClose: () => void;
  onSaved?: (seriesId: number, hasNote: boolean, rating: number | null) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [paperTone, setPaperTone] = useState<PaperTone>("cream");
  const [rating, setRating] = useState<number | null>(null);
  const [items, setItems] = useState<NoteItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [stickerOpen, setStickerOpen] = useState(false);

  const canvasRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef(new Map<string, HTMLDivElement>());
  const dragRef = useRef<{
    id: string;
    mode: "move" | "resize" | "rotate";
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origFontSize?: number;
    rectW: number;
    rectH: number;
    centerX: number;
    centerY: number;
    startAngle: number;
    origRot: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setMsg(null);
    const qs = publicHandle
      ? `seriesId=${book.id}&handle=${encodeURIComponent(publicHandle)}`
      : `seriesId=${book.id}`;
    fetch(`/api/ben/not?${qs}`)
      .then((r) => (r.ok ? (r.json() as Promise<BookNoteDoc>) : null))
      .then((doc) => {
        if (!active) return;
        if (doc) {
          setPaperTone(doc.paperTone);
          setRating(doc.rating);
          setItems(doc.items);
        }
        setDirty(false);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [book.id, publicHandle]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);

  const updateItem = useCallback((id: string, patch: Partial<NoteItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? ({ ...it, ...patch } as NoteItem) : it)));
    setDirty(true);
  }, []);

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
    setSelectedId((cur) => (cur === id ? null : cur));
    setDirty(true);
  }, []);

  const bringLayer = useCallback((id: string, dir: "front" | "back") => {
    setItems((prev) => {
      const idx = prev.findIndex((x) => x.id === id);
      if (idx < 0) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      if (dir === "front") copy.push(item);
      else copy.unshift(item);
      return copy;
    });
    setDirty(true);
  }, []);

  const duplicateItem = useCallback((id: string) => {
    setItems((prev) => {
      if (prev.length >= 35) return prev;
      const src = prev.find((x) => x.id === id);
      if (!src) return prev;
      const nextId = uid();
      const cloned = {
        ...src,
        id: nextId,
        x: Math.min(88, src.x + 4),
        y: Math.min(88, src.y + 4),
      } as NoteItem;
      setSelectedId(nextId);
      return [...prev, cloned];
    });
    setDirty(true);
  }, []);

  const scaleItem = useCallback((id: string, deltaPct: number) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const minW = it.type === "text" ? 12 : it.type === "sticker" ? 6 : 8;
        const maxW = it.type === "text" ? 96 : it.type === "sticker" ? 55 : 80;
        const w = Math.round(Math.min(maxW, Math.max(minW, it.w + deltaPct)) * 10) / 10;
        if (it.type === "text") {
          const fontSize = Math.min(64, Math.max(10, Math.round(it.fontSize + deltaPct * 0.45)));
          return { ...it, w, fontSize };
        }
        return { ...it, w };
      }),
    );
    setDirty(true);
  }, []);

  const addText = () => {
    if (items.length >= 35) {
      setMsg("Bir sayfada en fazla 35 öğe bulunabilir.");
      return;
    }
    const id = uid();
    const offset = (items.length % 5) * 6;
    const defaultColor = paperTone === "charcoal" ? "#F5F0E8" : "#1C1917";
    const next: NoteItem = {
      id,
      type: "text",
      x: Math.min(48, 8 + offset),
      y: Math.min(68, 10 + offset * 1.4),
      w: 44,
      content: "Notunu buraya yaz…",
      font: "hand",
      fontSize: 20,
      color: defaultColor,
      rotation: 0,
    };
    setItems((prev) => [...prev, next]);
    setSelectedId(id);
    setDirty(true);
    setMsg(null);
  };

  const addSticker = (stickerId: StickerId) => {
    if (items.length >= 35) {
      setMsg("Bir sayfada en fazla 35 öğe bulunabilir.");
      return;
    }
    const id = uid();
    const offset = (items.length % 6) * 7;
    const next: NoteItem = {
      id,
      type: "sticker",
      x: Math.min(72, 16 + offset),
      y: Math.min(72, 14 + offset),
      w: 14,
      stickerId,
      rotation: 0,
    };
    setItems((prev) => [...prev, next]);
    setSelectedId(id);
    setStickerOpen(false);
    setDirty(true);
    setMsg(null);
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (items.filter((i) => i.type === "image").length >= 6) {
      setMsg("Bir sayfada en fazla 6 görsel çıkartma ekleyebilirsin.");
      return;
    }
    const dataUrl = await compressImageToDataUrl(file);
    if (!dataUrl) {
      setMsg("Görsel işlenemedi; daha küçük bir PNG/JPG/WebP dene.");
      return;
    }
    const id = uid();
    const next: NoteItem = {
      id,
      type: "image",
      x: 54,
      y: 16,
      w: 24,
      dataUrl,
      rotation: 0,
    };
    setItems((prev) => [...prev, next]);
    setSelectedId(id);
    setDirty(true);
    setMsg(null);
  };

  const startDrag = (e: React.PointerEvent, item: NoteItem, mode: "move" | "resize" | "rotate") => {
    if (readOnly) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSelectedId(item.id);

    const elBox = itemRefs.current.get(item.id)?.getBoundingClientRect();
    const centerX = elBox ? elBox.left + elBox.width / 2 : rect.left + ((item.x + item.w / 2) / 100) * rect.width;
    const centerY = elBox ? elBox.top + elBox.height / 2 : rect.top + (item.y / 100) * rect.height + 28;
    const startAngle = (Math.atan2(e.clientY - centerY, e.clientX - centerX) * 180) / Math.PI;

    dragRef.current = {
      id: item.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origX: item.x,
      origY: item.y,
      origW: item.w,
      origFontSize: item.type === "text" ? item.fontSize : undefined,
      rectW: rect.width,
      rectH: rect.height,
      centerX,
      centerY,
      startAngle,
      origRot: item.rotation ?? 0,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dxPct = ((e.clientX - d.startX) / d.rectW) * 100;
    const dyPct = ((e.clientY - d.startY) / d.rectH) * 100;
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== d.id) return it;
        if (d.mode === "move") {
          const x = Math.round(Math.min(90, Math.max(0, d.origX + dxPct)) * 10) / 10;
          const y = Math.round(Math.min(90, Math.max(0, d.origY + dyPct)) * 10) / 10;
          return { ...it, x, y } as NoteItem;
        }
        if (d.mode === "rotate") {
          const angle = (Math.atan2(e.clientY - d.centerY, e.clientX - d.centerX) * 180) / Math.PI;
          let rot = Math.round(d.origRot + (angle - d.startAngle));
          rot = ((rot % 360) + 360) % 360;
          return { ...it, rotation: rot } as NoteItem;
        }
        const minW = it.type === "text" ? 12 : it.type === "sticker" ? 6 : 8;
        const maxW = it.type === "text" ? 96 : it.type === "sticker" ? 55 : 80;
        const w = Math.round(Math.min(maxW, Math.max(minW, d.origW + dxPct)) * 10) / 10;
        if (it.type === "text" && d.origFontSize) {
          const scale = w / Math.max(1, d.origW);
          const fontSize = Math.min(64, Math.max(10, Math.round(d.origFontSize * scale)));
          return { ...it, w, fontSize } as NoteItem;
        }
        return { ...it, w } as NoteItem;
      }),
    );
    setDirty(true);
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const save = async () => {
    if (readOnly) return;
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/ben/not", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seriesId: book.id, paperTone, rating, items }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setMsg(data.error ?? "Kaydedilemedi.");
      } else {
        setDirty(false);
        setMsg("Not defterin kaydedildi.");
        onSaved?.(book.id, items.length > 0 || rating !== null, rating);
      }
    } catch {
      setMsg("Bağlantı hatası, tekrar dene.");
    } finally {
      setSaving(false);
    }
  };

  const selected = items.find((i) => i.id === selectedId) ?? null;
  const tone = PAPER_TONES[paperTone];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${book.title} özel not defteri`}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-0 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[100dvh] w-full max-w-5xl flex-col overflow-hidden bg-[var(--c-card-solid)] text-ink sm:h-auto sm:max-h-[92dvh] sm:border-[3px] sm:border-[var(--mag-border)]">
        {/* Üst Başlık Çubuğu */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b-[2.5px] border-[var(--mag-border)] bg-[var(--mag-yl-bg)] px-3.5 py-3 text-[var(--mag-yl-ink)] sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="mag-cv w-10 shrink-0 !border-2">
              <Cover title={book.name} url={book.coverUrl} fillContainer sizes="48px" small />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-lg sm:text-xl">{book.title}</h2>
              <p className="truncate text-xs font-semibold opacity-85">
                {book.author ? `${book.author} · ` : ""}{book.publisher} · {book.volumes} cilt rafında
                {" · "}
                <Link href={`/seri/${book.slug}`} className="font-extrabold underline decoration-2 underline-offset-2" onClick={onClose}>
                  Seri sayfası ↗
                </Link>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 1-5 Yıldız Puanı */}
            <div className="flex min-h-10 items-center gap-0.5 border-2 border-[var(--mag-border)] bg-[var(--c-card-solid)] px-2.5 py-1 text-ink" aria-label="Puan">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  disabled={readOnly}
                  onClick={() => {
                    setRating((cur) => (cur === star ? null : star));
                    setDirty(true);
                  }}
                  className={`px-0.5 text-lg leading-none transition ${
                    (rating ?? 0) >= star ? "text-[var(--mag-cover-bg)] dark:text-[var(--mag-yellow)]" : "text-muted/35"
                  } ${readOnly ? "cursor-default" : "cursor-pointer hover:scale-110"}`}
                  aria-label={`${star} yıldız`}
                >
                  ★
                </button>
              ))}
            </div>

            {!readOnly && (
              <button
                type="button"
                disabled={saving}
                onClick={save}
                className="btn-primary min-h-10 px-4 text-xs disabled:opacity-50"
              >
                {saving ? "Kaydediliyor…" : dirty ? "Kaydet *" : "Kaydet"}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="glass-btn min-h-10 px-3 text-xs"
              aria-label="Not defterini kapat"
            >
              Kapat ✕
            </button>
          </div>
        </div>

        {/* Düzenleme Araç Çubuğu */}
        {!readOnly && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--mag-border)] bg-bg px-3.5 py-2.5 sm:px-5">
            <div className="relative flex flex-wrap items-center gap-2">
              <button type="button" onClick={addText} className="glass-btn min-h-10 px-3 text-xs">
                + Yazı
              </button>
              <button
                type="button"
                onClick={() => setStickerOpen((o) => !o)}
                className="glass-btn min-h-10 px-3 text-xs"
              >
                + Çıkartma
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="glass-btn min-h-10 px-3 text-xs"
              >
                + Görsel
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImageFile}
                className="hidden"
              />

              {stickerOpen && (
                <div className="mag-panel-hard absolute top-full left-0 z-30 mt-2 grid w-64 grid-cols-5 gap-2 p-3">
                  {BUILTIN_STICKERS.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => addSticker(st)}
                      title={STICKER_LABELS[st]}
                      className="flex aspect-square cursor-pointer items-center justify-center border border-transparent p-1.5 hover:border-[var(--mag-border)] hover:bg-bg"
                    >
                      <StickerSvg id={st} />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Kâğıt Tonu Seçici (renk noktaları) */}
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold text-muted">Kâğıt:</span>
              {(Object.keys(PAPER_TONES) as PaperTone[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setPaperTone(k);
                    setDirty(true);
                  }}
                  title={PAPER_TONES[k].label}
                  className={`h-7 w-7 cursor-pointer rounded-full border-2 transition ${
                    paperTone === k ? "scale-110 border-[var(--mag-cover-bg)]" : "border-[var(--mag-border)]"
                  }`}
                  style={{ background: PAPER_TONES[k].bg }}
                  aria-label={PAPER_TONES[k].label}
                />
              ))}
            </div>
          </div>
        )}

        {/* Seçili Öğe Biçimlendirme Çubuğu */}
        {!readOnly && selected && (
          <div className="no-scrollbar flex items-center gap-2.5 overflow-x-auto border-b-2 border-[var(--mag-border)] bg-card px-3.5 py-2 text-xs sm:flex-wrap sm:overflow-visible sm:px-5">
            {selected.type === "text" && (
              <>
                <label className="flex shrink-0 items-center gap-1.5">
                  <span className="font-bold text-muted">Font:</span>
                  <select
                    value={selected.font}
                    onChange={(e) => updateItem(selected.id, { font: e.target.value as NoteFont })}
                    className="mag-select !min-h-9 !py-0"
                  >
                    {(Object.keys(NOTE_FONTS) as NoteFont[]).map((f) => (
                      <option key={f} value={f}>
                        {NOTE_FONTS[f].label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex shrink-0 items-center gap-1.5">
                  <span className="font-bold text-muted">Yazı:</span>
                  <input
                    type="range"
                    min={10}
                    max={64}
                    value={selected.fontSize}
                    onChange={(e) => updateItem(selected.id, { fontSize: Number(e.target.value) })}
                    className="w-20 accent-[var(--mag-cover-bg)]"
                  />
                  <span className="w-8 font-mono font-bold">{selected.fontSize}px</span>
                </label>

                <div className="flex shrink-0 items-center gap-1.5">
                  {NOTE_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      title={c.label}
                      onClick={() => updateItem(selected.id, { color: c.id })}
                      className={`h-6 w-6 cursor-pointer rounded-full border-2 ${
                        selected.color === c.id ? "scale-110 border-[var(--mag-cover-bg)]" : "border-[var(--mag-border)]"
                      }`}
                      style={{ background: c.id }}
                      aria-label={c.label}
                    />
                  ))}
                </div>
              </>
            )}

            {/* Büyüt / Küçült Kontrolleri */}
            <div className="flex shrink-0 items-center gap-1">
              <span className="font-bold text-muted">Boyut:</span>
              <button
                type="button"
                onClick={() => scaleItem(selected.id, -5)}
                className="glass-btn h-9 min-h-9 w-9 p-0 text-sm"
                title="Küçült"
                aria-label="Küçült"
              >
                −
              </button>
              <input
                type="range"
                min={selected.type === "text" ? 12 : selected.type === "sticker" ? 6 : 8}
                max={selected.type === "text" ? 96 : selected.type === "sticker" ? 55 : 80}
                value={Math.round(selected.w)}
                onChange={(e) => updateItem(selected.id, { w: Number(e.target.value) })}
                className="w-20 accent-[var(--mag-cover-bg)]"
              />
              <button
                type="button"
                onClick={() => scaleItem(selected.id, 5)}
                className="glass-btn h-9 min-h-9 w-9 p-0 text-sm"
                title="Büyüt"
                aria-label="Büyüt"
              >
                +
              </button>
              <span className="w-8 font-mono font-bold">%{Math.round(selected.w)}</span>
            </div>

            {/* 360° Çevirme Kontrolleri */}
            <div className="flex shrink-0 items-center gap-1">
              <span className="font-bold text-muted">Döndür:</span>
              <button
                type="button"
                onClick={() => updateItem(selected.id, { rotation: (((selected.rotation ?? 0) - 45) % 360 + 360) % 360 })}
                className="glass-btn min-h-9 px-2.5 text-[11px]"
                title="45° sola döndür"
              >
                ↺ -45°
              </button>
              <input
                type="range"
                min={0}
                max={360}
                value={((Math.round(selected.rotation ?? 0) % 360) + 360) % 360}
                onChange={(e) => updateItem(selected.id, { rotation: Number(e.target.value) })}
                className="w-20 accent-[var(--mag-cover-bg)]"
              />
              <span className="w-9 font-mono font-bold">{((Math.round(selected.rotation ?? 0) % 360) + 360) % 360}°</span>
              <button
                type="button"
                onClick={() => updateItem(selected.id, { rotation: ((selected.rotation ?? 0) + 45) % 360 })}
                className="glass-btn min-h-9 px-2.5 text-[11px]"
                title="45° sağa döndür"
              >
                ↻ +45°
              </button>
              {(selected.rotation ?? 0) !== 0 && (
                <button
                  type="button"
                  onClick={() => updateItem(selected.id, { rotation: 0 })}
                  className="glass-btn min-h-9 px-2.5 text-[11px]"
                  title="Açıyı sıfırla"
                >
                  0°
                </button>
              )}
            </div>

            {/* Katman, Çoğalt ve Sil */}
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => bringLayer(selected.id, "front")}
                className="glass-btn min-h-9 px-2.5 text-[11px]"
                title="En öne al"
              >
                Öne Al
              </button>
              <button
                type="button"
                onClick={() => bringLayer(selected.id, "back")}
                className="glass-btn min-h-9 px-2.5 text-[11px]"
                title="En arkaya gönder"
              >
                Arkaya
              </button>
              <button
                type="button"
                onClick={() => duplicateItem(selected.id)}
                className="glass-btn min-h-9 px-2.5 text-[11px]"
                title="Öğeyi çoğalt"
              >
                Çoğalt
              </button>
              <button
                type="button"
                onClick={() => removeItem(selected.id)}
                className="glass-btn glass-btn-danger min-h-9 px-3 text-[11px]"
              >
                Sil
              </button>
            </div>
          </div>
        )}

        {/* Not Defteri Sayfası (Serbest Tuval) */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {msg && (
            <p className="mb-3 border-2 border-[var(--mag-border)] bg-[var(--mag-yl-bg)] px-4 py-2 text-center text-xs font-extrabold text-[var(--mag-yl-ink)]">
              {msg}
            </p>
          )}

          <div
            ref={canvasRef}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onClick={() => setSelectedId(null)}
            className="relative mx-auto min-h-[22rem] w-full max-w-4xl touch-none overflow-hidden border-[3px] border-[var(--mag-border)] sm:aspect-[16/10] sm:min-h-[26rem]"
            style={{
              backgroundColor: tone.bg,
              color: tone.fg,
              backgroundImage: `linear-gradient(90deg, transparent 3.2rem, rgba(225,0,45,0.22) 3.2rem, rgba(225,0,45,0.22) 3.32rem, transparent 3.32rem), repeating-linear-gradient(to bottom, transparent 0 1.95rem, ${tone.line} 1.95rem 2rem)`,
            }}
          >
            {loading && (
              <div className="grid h-full min-h-[22rem] place-items-center text-sm font-bold opacity-60">
                Not defteri açılıyor…
              </div>
            )}

            {!loading && items.length === 0 && (
              <div className="pointer-events-none grid h-full min-h-[22rem] place-items-center p-8 text-center">
                <div className="max-w-sm">
                  <p className="font-display text-xl opacity-85">
                    {readOnly ? "Bu seri için henüz not bırakılmamış" : "Bu kitabın özel not defteri boş"}
                  </p>
                  {!readOnly && (
                    <p className="mt-2 text-xs leading-relaxed opacity-75">
                      Yukarıdan <b>+ Yazı</b>, <b>+ Çıkartma</b> veya <b>+ Görsel</b> diyerek sayfanın dilediğin yerine notlarını yerleştir, büyütüp küçült ve 360° çevir.
                    </p>
                  )}
                </div>
              </div>
            )}

            {!loading &&
              items.map((it) => {
                const isSel = !readOnly && selectedId === it.id;
                const style: React.CSSProperties = {
                  left: `${it.x}%`,
                  top: `${it.y}%`,
                  width: `${it.w}%`,
                  transform: `rotate(${it.rotation ?? 0}deg)`,
                };

                return (
                  <div
                    key={it.id}
                    ref={(el) => {
                      if (el) itemRefs.current.set(it.id, el);
                      else itemRefs.current.delete(it.id);
                    }}
                    style={style}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!readOnly) setSelectedId(it.id);
                    }}
                    className={`absolute select-none ${
                      isSel
                        ? "z-20 ring-2 ring-[var(--mag-cover-bg)] ring-offset-2 ring-offset-transparent"
                        : "z-10"
                    }`}
                  >
                    {/* Üst 360° Serbest Döndürme Tutamacı */}
                    {isSel && (
                      <div className="absolute -top-11 left-1/2 flex -translate-x-1/2 flex-col items-center">
                        <button
                          type="button"
                          aria-label="360 derece döndür"
                          title="Tut ve 360° çevir"
                          onPointerDown={(e) => startDrag(e, it, "rotate")}
                          className="flex h-9 w-9 cursor-grab items-center justify-center border-2 border-[var(--mag-border)] bg-[var(--mag-yellow)] text-sm font-extrabold text-[#15152b] active:cursor-grabbing"
                        >
                          ↻
                        </button>
                        <span className="h-2.5 w-0.5 bg-[var(--mag-cover-bg)]" aria-hidden />
                      </div>
                    )}

                    {it.type === "text" ? (
                      <div className="relative">
                        {!readOnly && (
                          <div
                            onPointerDown={(e) => startDrag(e, it, "move")}
                            className={`mb-0.5 inline-flex min-h-7 cursor-grab items-center gap-1 bg-[var(--c-accent)] px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--c-on-accent)] active:cursor-grabbing ${
                              isSel ? "opacity-100" : "opacity-0 hover:opacity-100"
                            }`}
                          >
                            ⋮⋮ Taşı
                          </div>
                        )}
                        {readOnly ? (
                          <div
                            className="whitespace-pre-wrap break-words px-1 py-0.5 leading-snug"
                            style={{
                              fontFamily: NOTE_FONTS[it.font].css,
                              fontSize: `${it.fontSize}px`,
                              color: it.color,
                            }}
                          >
                            {it.content}
                          </div>
                        ) : (
                          <textarea
                            value={it.content}
                            onChange={(e) => updateItem(it.id, { content: e.target.value })}
                            onFocus={() => setSelectedId(it.id)}
                            rows={Math.max(2, it.content.split("\n").length)}
                            aria-label="Not metni"
                            className="w-full resize-none bg-transparent px-1 py-0.5 leading-snug outline-none focus:bg-black/5"
                            style={{
                              fontFamily: NOTE_FONTS[it.font].css,
                              fontSize: `${it.fontSize}px`,
                              color: it.color,
                            }}
                          />
                        )}
                      </div>
                    ) : it.type === "sticker" ? (
                      <div
                        onPointerDown={(e) => startDrag(e, it, "move")}
                        className={`aspect-square w-full ${readOnly ? "" : "cursor-grab active:cursor-grabbing"}`}
                      >
                        <StickerSvg id={it.stickerId} />
                      </div>
                    ) : (
                      <div
                        onPointerDown={(e) => startDrag(e, it, "move")}
                        className={`overflow-hidden border-[3px] border-[var(--mag-border)] bg-white ${
                          readOnly ? "" : "cursor-grab active:cursor-grabbing"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={it.dataUrl} alt="Kullanıcı çıkartması" draggable={false} className="block h-auto w-full" />
                      </div>
                    )}

                    {/* Köşeden boyutlandırma tutamacı */}
                    {isSel && (
                      <button
                        type="button"
                        aria-label="Boyutu değiştir"
                        title="Tut ve büyüt / küçült"
                        onPointerDown={(e) => startDrag(e, it, "resize")}
                        className="absolute -right-4 -bottom-4 flex h-9 w-9 cursor-nwse-resize items-center justify-center border-2 border-[var(--mag-border)] bg-[var(--mag-cover-bg)] text-sm font-extrabold text-white"
                      >
                        ⤢
                      </button>
                    )}
                  </div>
                );
              })}
          </div>

          {!readOnly && (
            <p className="mt-3 text-center text-xs text-muted">
              İpucu: Seçili öğeyi sürükleyip taşıyabilir, üstteki <b>↻</b> tutamacından 360° çevirebilir ve sağ alttaki <b>⤢</b> tutamacından büyütüp küçültebilirsin.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
