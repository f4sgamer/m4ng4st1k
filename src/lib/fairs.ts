import { sql } from "drizzle-orm";
import { rows } from "@/db/client";

/** Fuar ve etkinlik haberleri: Manga Haberleri sayfasının alt kategorisi. */
export const FAIR_NEWS_PATH = "/haberler?kategori=fuar";

export const FAIR_KINDS = {
  kitap: "Kitap Fuarı",
  anime: "Anime & Manga Etkinliği",
  "cizgi-roman": "Çizgi Roman & Pop Kültür",
} as const;
export type FairKind = keyof typeof FAIR_KINDS;
export const isFairKind = (v: string): v is FairKind => Object.hasOwn(FAIR_KINDS, v);

export type Fair = {
  id: number; slug: string; name: string; kind: string; city: string; venue: string; address: string | null;
  startDate: string | null; endDate: string | null; note: string | null; organizer: string | null;
  website: string | null; sourceName: string | null; sourceUrl: string | null; verified: boolean; active: boolean;
};

const FAIR_COLS = sql`id, slug, name, kind, city, venue, address,
  start_date::text AS "startDate", end_date::text AS "endDate", note, organizer, website,
  source_name AS "sourceName", source_url AS "sourceUrl", verified, active`;

/** Yönetim için tüm fuarlar (yaklaşan önce, tarihsizler sonda). */
export const adminFairs = () => rows<Fair>(sql`
  SELECT ${FAIR_COLS} FROM fairs ORDER BY start_date ASC NULLS LAST, name ASC`);

/** Herkese açık takvim: aktif fuarlar, son 1 yıl dahil (geçmişler ayrı gösterilir). */
export const publicFairs = () => rows<Fair>(sql`
  SELECT ${FAIR_COLS} FROM fairs
  WHERE active AND (end_date IS NULL OR end_date >= current_date - interval '365 days')
  ORDER BY start_date ASC NULLS LAST, name ASC`);

/** Bugünün tarihi (Europe/Istanbul, YYYY-MM-DD). */
export const todayTr = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(now);

export type FairStatus = "ongoing" | "upcoming" | "past" | "tba";

export function fairStatus(f: Pick<Fair, "startDate" | "endDate">, today = todayTr()): FairStatus {
  if (!f.startDate) return "tba";
  const end = f.endDate ?? f.startDate;
  if (end < today) return "past";
  if (f.startDate <= today) return "ongoing";
  return "upcoming";
}

const DAY = 86_400_000;
const utc = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));

/** Başlangıca kalan gün (bugün başlıyorsa 0). */
export const daysUntil = (start: string, today = todayTr()) => Math.round((utc(start) - utc(today)) / DAY);

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const part = (d: string) => ({ y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)) - 1, d: Number(d.slice(8, 10)) });

/** "12–20 Aralık 2026", "26 Eylül – 3 Ekim 2027", "30 Aralık 2026 – 3 Ocak 2027" */
export function formatFairDates(start: string | null, end: string | null): string {
  if (!start) return "Tarih henüz açıklanmadı";
  const a = part(start);
  if (!end || end === start) return `${a.d} ${MONTHS[a.m]} ${a.y}`;
  const b = part(end);
  if (a.y !== b.y) return `${a.d} ${MONTHS[a.m]} ${a.y} – ${b.d} ${MONTHS[b.m]} ${b.y}`;
  if (a.m !== b.m) return `${a.d} ${MONTHS[a.m]} – ${b.d} ${MONTHS[b.m]} ${b.y}`;
  return `${a.d}–${b.d} ${MONTHS[b.m]} ${b.y}`;
}

const SHORT_MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

/** Kısa tarih rozeti: { days: "12–20", months: "Ara 2026" } / { days: "25–3", months: "Eyl–Eki 2027" } */
export function shortFairDates(start: string, end: string | null): { days: string; months: string } {
  const a = part(start), b = part(end ?? start);
  const days = a.y === b.y && a.m === b.m && a.d === b.d ? `${a.d}` : `${a.d}–${b.d}`;
  const months = a.m === b.m && a.y === b.y ? `${SHORT_MONTHS[a.m]} ${a.y}` : `${SHORT_MONTHS[a.m]}–${SHORT_MONTHS[b.m]} ${b.y}`;
  return { days, months };
}

/** Google Haritalar arama bağlantısı (mekân + adres + şehir). */
export function mapsUrl(f: Pick<Fair, "venue" | "address" | "city">): string {
  const q = [f.venue, f.address, f.city].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

const icsText = (v: string) => v.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");

/** Takvime eklemek için tam gün iCalendar etkinliği. Tarihi yoksa null. */
export function fairIcs(f: Fair, siteUrl: string, now = new Date()): string | null {
  if (!f.startDate) return null;
  const endExclusive = new Date(utc(f.endDate ?? f.startDate) + DAY).toISOString().slice(0, 10);
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const location = [f.venue, f.address, f.city].filter(Boolean).join(", ");
  const desc = [f.note, f.organizer ? `Düzenleyen: ${f.organizer}` : null, f.website, `${siteUrl}/anime-fuarlari`]
    .filter(Boolean)
    .join("\n");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Mangastik//Fuar Takvimi//TR",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${f.slug}@mangastik`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${f.startDate.replace(/-/g, "")}`,
    `DTEND;VALUE=DATE:${endExclusive.replace(/-/g, "")}`,
    `SUMMARY:${icsText(f.name)}`,
    `LOCATION:${icsText(location)}`,
    `DESCRIPTION:${icsText(desc)}`,
    ...(f.website ? [`URL:${f.website}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
