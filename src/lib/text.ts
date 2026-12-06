const MAP: Record<string, string> = { ı: "i", ğ: "g", ü: "u", ş: "s", ö: "o", ç: "c" };

/** Türkçe karakter duyarsız arama biçimi: "ÇİZGİ Işık" → "cizgi isik" */
export function fold(s: string): string {
  return s
    .toLocaleLowerCase("tr-TR")
    .replace(/[ığüşöç]/g, (c) => MAP[c])
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export const slugify = (s: string) => fold(s).replace(/ /g, "-");

/** Aramayı kelimelere böler; "cilt", "vol" gibi dolgu kelimeleri atar. */
export function searchTokens(q: string): string[] {
  return fold(q).split(" ").filter((t) => t && !["cilt", "vol", "volume", "manga"].includes(t)).slice(0, 8);
}

/** Numarasız (tek ciltlik) eserlerde numara 0'dır. */
/** Kutulu set gibi adı harf içeren etiketler ("Part 1 + Part 2 Kutulu Set") olduğu gibi gösterilir; "25-26" gibi aralıklar cilt sayılır. */
const named = (label?: string | null): label is string => !!label && /[a-zçğıöşü]/i.test(label);
export const volumeName = (title: string, number: number, label?: string | null) =>
  named(label) ? `${title} ${label}` : number ? `${title} ${label ?? number}. Cilt` : title;
export const volumeShort = (number: number, label?: string | null) =>
  named(label) ? label : number ? `${label ?? number}. Cilt` : "Tek cilt";

export const formatPrice = (kurus: number) =>
  new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", minimumFractionDigits: 2 }).format(kurus / 100);

/** Yazım hatası toleranslı 0..1 benzerlik (Dice harf ikilileri). */
export function fuzzyScore(a: string, b: string): number {
  const x = fold(a).replace(/ /g, ""), y = fold(b).replace(/ /g, "");
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.length >= 3 && y.includes(x)) return Math.min(0.95, Math.max(0.78, x.length / y.length));
  if (y.length >= 4 && x.includes(y) && y.length / x.length >= 0.5) return Math.min(0.9, y.length / x.length);
  if (x.length < 2 || y.length < 2) return 0;
  const g = new Map<string, number>();
  for (let i = 0; i < x.length - 1; i++) { const k = x.slice(i, i + 2); g.set(k, (g.get(k) ?? 0) + 1); }
  let hit = 0;
  for (let i = 0; i < y.length - 1; i++) {
    const k = y.slice(i, i + 2), n = g.get(k) ?? 0;
    if (n > 0) { hit++; g.set(k, n - 1); }
  }
  return (2 * hit) / (x.length + y.length - 2);
}

/**
 * Bir seriyi yazım hatalı sorguyla puanlar. Yazar adı eşleşmesi başlıktan daha düşük ağırlık alır:
 * aksi halde "bersek" araması, yazarı "Bekir Sert" olan bir seriyi Berserk'in önüne geçiriyordu.
 */
export function seriesMatchScore(q: string, title: string, aliases: readonly string[] = [], author?: string | null): number {
  const t = Math.max(fuzzyScore(q, title), ...aliases.map((a) => fuzzyScore(q, a)));
  const a = author ? fuzzyScore(q, author) * 0.85 : 0;
  return Math.max(t, a);
}

/** 13 haneli ISBN doğrulama ve temizleme (tire/boşlukları atar). */
export function cleanIsbn13(raw: string): string | null {
  const d = raw.replace(/[^0-9]/g, "");
  if (d.length !== 13 || !(d.startsWith("978") || d.startsWith("979"))) return null;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(d[i]) * (i % 2 ? 3 : 1);
  return (10 - (sum % 10)) % 10 === Number(d[12]) ? d : null;
}
