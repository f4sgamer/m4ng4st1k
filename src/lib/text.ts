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
export const volumeName = (title: string, number: number, label?: string | null) => (number ? `${title} ${label ?? number}. Cilt` : title);
export const volumeShort = (number: number, label?: string | null) => (number ? `${label ?? number}. Cilt` : "Tek cilt");

export const formatPrice = (kurus: number) =>
  new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", minimumFractionDigits: 2 }).format(kurus / 100);
