/**
 * Genel arama sorgularını ("en ucuz manga", "manga fiyatları", "indirimli manga", "manga seti") hedefleyen
 * açılış sayfaları. Altbilgi, ana sayfa ve sayfaların birbirine verdiği iç bağlantılar bu listeden üretilir;
 * böylece arama motorları her sayfaya sitenin her yerinden ulaşır.
 */
export const LANDING_PAGES = [
  { path: "/en-ucuz-manga", label: "En Ucuz Mangalar", blurb: "Şu an stokta en ucuza satılan Türkçe manga ciltleri" },
  { path: "/manga-fiyatlari", label: "Manga Fiyatları", blurb: "Türkçe manga kaç TL? Yayınevi ve kitapçı bazında ortalama fiyatlar" },
  { path: "/indirimli-manga", label: "İndirimli Mangalar", blurb: "Fiyatı gerçekten düşen ve liste fiyatının altındaki mangalar" },
  { path: "/manga-setleri", label: "Manga Setleri", blurb: "Bir seriyi baştan sona en ucuza tamamlamanın maliyeti" },
] as const;

/** "Aralık 2026" biçiminde güncel ay (İstanbul saatiyle) — başlıklarda tazelik sinyali. */
export function monthYearTr(d = new Date()): string {
  const s = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "Europe/Istanbul" }).format(d);
  return s.charAt(0).toLocaleUpperCase("tr") + s.slice(1);
}

/** Dizinin ortancası (boşsa null). */
export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const a = [...xs].sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2);
}
