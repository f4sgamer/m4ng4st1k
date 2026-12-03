export const NOTE_FONTS = {
  sans: { label: "Modern Sans", css: "var(--font-body), system-ui, sans-serif" },
  serif: { label: "Kitap Serif", css: "var(--font-serif), Georgia, serif" },
  hand: { label: "El Yazısı", css: "var(--font-hand), cursive" },
  mono: { label: "Daktilo", css: "var(--font-mono), monospace" },
  display: { label: "Başlık", css: "var(--font-head), sans-serif" },
} as const;
export type NoteFont = keyof typeof NOTE_FONTS;

export const PAPER_TONES = {
  cream: { label: "Krem Kâğıt", bg: "#FAF6EE", fg: "#1C1917", line: "rgba(120, 95, 70, 0.14)" },
  warm: { label: "Sıcak Defter", bg: "#F3EADF", fg: "#261E18", line: "rgba(120, 90, 60, 0.18)" },
  linen: { label: "Keten Beyaz", bg: "#FFFFFF", fg: "#18181B", line: "rgba(24, 24, 27, 0.10)" },
  charcoal: { label: "Gece Mürekkep", bg: "#1B1917", fg: "#F5F0E8", line: "rgba(255, 245, 230, 0.12)" },
} as const;
export type PaperTone = keyof typeof PAPER_TONES;

export const NOTE_COLORS = [
  { id: "#1C1917", label: "Mürekkep" },
  { id: "#7C2D12", label: "Kahve" },
  { id: "#991B1B", label: "Bordo" },
  { id: "#166534", label: "Orman" },
  { id: "#1E3A8A", label: "Lacivert" },
  { id: "#6B7280", label: "Kurşun" },
  { id: "#F5F0E8", label: "Krem" },
] as const;

export const BUILTIN_STICKERS = [
  "star", "heart", "coffee", "bookmark", "bubble", "sparkle", "paw", "stamp", "flower", "moon",
] as const;
export type StickerId = (typeof BUILTIN_STICKERS)[number];

export type NoteItem =
  | {
      id: string;
      type: "text";
      x: number;
      y: number;
      w: number;
      content: string;
      font: NoteFont;
      fontSize: number;
      color: string;
      rotation?: number;
    }
  | {
      id: string;
      type: "sticker";
      x: number;
      y: number;
      w: number;
      stickerId: StickerId;
      rotation?: number;
    }
  | {
      id: string;
      type: "image";
      x: number;
      y: number;
      w: number;
      dataUrl: string;
      rotation?: number;
    };

export type BookNoteDoc = {
  seriesId: number;
  paperTone: PaperTone;
  rating: number | null;
  items: NoteItem[];
  updatedAt: string | null;
};

const clamp = (n: unknown, min: number, max: number, fallback: number) =>
  typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n * 10) / 10)) : fallback;

const ALLOWED_COLORS = new Set<string>(NOTE_COLORS.map((c) => c.id));
const ALLOWED_STICKERS = new Set<string>(BUILTIN_STICKERS);

/** Sunucu & istemci ortak doğrulama ve temizleme (XSS / aşırı boyut koruması). */
export function sanitizeBookNote(input: unknown): { paperTone: PaperTone; rating: number | null; items: NoteItem[] } | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  const paperTone: PaperTone = typeof o.paperTone === "string" && Object.hasOwn(PAPER_TONES, o.paperTone) ? (o.paperTone as PaperTone) : "cream";
  const rating = o.rating === null || o.rating === undefined
    ? null
    : Number.isInteger(o.rating) && (o.rating as number) >= 1 && (o.rating as number) <= 5
      ? (o.rating as number)
      : null;

  if (!Array.isArray(o.items) || o.items.length > 35) return null;
  const items: NoteItem[] = [];
  let imageCount = 0;

  for (const raw of o.items) {
    if (!raw || typeof raw !== "object") continue;
    const it = raw as Record<string, unknown>;
    const id = typeof it.id === "string" && /^[a-zA-Z0-9_-]{1,36}$/.test(it.id) ? it.id : `n-${items.length + 1}`;
    const x = clamp(it.x, 0, 92, 8);
    const y = clamp(it.y, 0, 92, 8);
    const rotation = clamp(it.rotation, -360, 360, 0);

    if (it.type === "text") {
      const content = typeof it.content === "string" ? it.content.slice(0, 1500) : "";
      const font: NoteFont = typeof it.font === "string" && Object.hasOwn(NOTE_FONTS, it.font) ? (it.font as NoteFont) : "sans";
      const fontSize = clamp(it.fontSize, 10, 64, 16);
      const color = typeof it.color === "string" && ALLOWED_COLORS.has(it.color) ? it.color : "#1C1917";
      items.push({ id, type: "text", x, y, w: clamp(it.w, 12, 96, 46), content, font, fontSize, color, rotation });
    } else if (it.type === "sticker" && typeof it.stickerId === "string" && ALLOWED_STICKERS.has(it.stickerId)) {
      items.push({ id, type: "sticker", x, y, w: clamp(it.w, 6, 55, 16), stickerId: it.stickerId as StickerId, rotation });
    } else if (it.type === "image" && typeof it.dataUrl === "string" && imageCount < 6) {
      if (/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(it.dataUrl) && it.dataUrl.length <= 140_000) {
        imageCount++;
        items.push({ id, type: "image", x, y, w: clamp(it.w, 8, 80, 28), dataUrl: it.dataUrl, rotation });
      }
    }
  }
  return { paperTone, rating, items };
}

