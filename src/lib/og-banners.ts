/** Paylaşım kartları (1200×630, public/og/<ad>.jpg). Bir görsel değişirse OG_VERSION artırılır; Discord vb. eskiyi önbellekte tutar. */
const OG_VERSION = 1;

const ALT = {
  ana: "Mangastik: en ucuz manga fiyatları",
  takvim: "Mangastik manga çıkış takvimi",
  manga: "Mangastik Türkçe manga serileri",
  kesfet: "Mangastik manga keşfet",
  "en-ucuz-manga": "Mangastik en ucuz mangalar",
  "indirimli-manga": "Mangastik indirimli mangalar",
  "manga-fiyatlari": "Mangastik güncel manga fiyatları",
  "manga-setleri": "Mangastik manga setleri",
  "manga-rehberi": "Mangastik manga rehberi",
  haberler: "Mangastik manga haberleri",
  "anime-fuarlari": "Mangastik anime fuarları",
  "ikinci-el": "Mangastik ikinci el manga pazarı",
  sohbet: "Mangastik manga sohbet odaları",
  topluluk: "Mangastik manga topluluğu",
  "oneri-asistani": "Mangastik manga öneri asistanı",
  yayinevi: "Mangastik manga yayınevleri",
} as const;

export type OgBanner = keyof typeof ALT;
export const OG_BANNERS = Object.keys(ALT) as OgBanner[];

export const ogImages = (b: OgBanner) => [{ url: `/og/${b}.jpg?v=${OG_VERSION}`, width: 1200, height: 630, alt: ALT[b] }];

/** Yolun ilk parçasıyla aynı adlı banner; yoksa genel site kartı. */
export function bannerForPath(path: string): OgBanner {
  const first = path.split(/[/?#]/)[1] ?? "";
  if (first === "seri" || first === "ara") return "manga";
  if (first === "tartisma") return "topluluk";
  // Kendi görselleri hazırlanana kadar en yakın konunun kartı
  if (first === "tur") return "kesfet";
  if (first === "tara") return "en-ucuz-manga";
  return OG_BANNERS.find((b) => b === first) ?? "ana";
}
