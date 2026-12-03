/** İstemci ve sunucuda ortak kullanılan Mangastik İkinci El Pazar Yeri kuralları, şeffaf ücret hesaplayıcı ve otomatik ilan metni üretici. */

export const CONDITIONS = {
  sifir_gibi: { label: "Sıfır Gibi", short: "Sıfır gibi", desc: "Okunmamış veya tek sefer özenle okunmuş, kusursuz kapak ve sırt." },
  cok_iyi: { label: "Çok İyi", short: "Çok iyi", desc: "Çok hafif raf izi dışında tertemiz, yırtık/kırık yok." },
  iyi: { label: "İyi", short: "İyi", desc: "Okuma izi veya hafif sararma olabilir, tüm sayfalar eksiksiz." },
  okunmus: { label: "Okunmuş", short: "Okunmuş", desc: "Belirgin okuma/köşe yıpranması var ama okumaya tamamen uygun." },
} as const;
export type MarketCondition = keyof typeof CONDITIONS;

export const CONDITION_TAGS = [
  "Şeffaf koruma poşetli",
  "Sırtında kırılma yok",
  "Sigarasız ortam",
  "1 kez okundu",
  "İlk baskı",
  "Poster / ayraç dahil",
  "Hafif sararma var",
  "Köşede hafif iz var",
] as const;

export const DELIVERY_MODES = {
  ikisi: { label: "Kargo + Elden Teslim", short: "Kargo & Elden" },
  kargo: { label: "Sadece Güvenli Kargo", short: "Güvenli Kargo" },
  elden: { label: "Sadece Elden Teslim (%0 Ücret)", short: "Elden (%0)" },
} as const;
export type DeliveryMode = keyof typeof DELIVERY_MODES;

export const ORDER_STATUS_LABELS: Record<string, string> = {
  awaiting_shipment: "Kargo bekleniyor",
  shipped: "Kargoya verildi",
  completed: "Tamamlandı",
  disputed: "İade / incelemede",
  refunded: "İade edildi (%100 güvence dahil)",
  cancelled: "İptal edildi",
};

export const TURKEY_CITIES = [
  "İstanbul", "Ankara", "İzmir", "Bursa", "Antalya", "Adana", "Konya", "Kocaeli", "Eskişehir", "Mersin",
  "Gaziantep", "Kayseri", "Samsun", "Denizli", "Muğla", "Sakarya", "Tekirdağ", "Trabzon", "Balıkesir", "Manisa",
  "Aydın", "Diyarbakır", "Edirne", "Hatay", "Kahramanmaraş", "Malatya", "Mardin", "Ordu", "Şanlıurfa", "Van",
  "Adıyaman", "Afyonkarahisar", "Ağrı", "Aksaray", "Amasya", "Ardahan", "Artvin", "Bartın", "Batman", "Bayburt",
  "Bilecik", "Bingöl", "Bitlis", "Bolu", "Burdur", "Çanakkale", "Çankırı", "Çorum", "Düzce", "Elazığ",
  "Erzincan", "Erzurum", "Giresun", "Gümüşhane", "Hakkari", "Iğdır", "Isparta", "Karabük", "Karaman", "Kars",
  "Kastamonu", "Kırıkkale", "Kırklareli", "Kırşehir", "Kilis", "Kütahya", "Muş", "Nevşehir", "Niğde", "Osmaniye",
  "Rize", "Siirt", "Sinop", "Sivas", "Şırnak", "Tokat", "Tunceli", "Uşak", "Yalova", "Yozgat", "Zonguldak",
] as const;

/**
 * Dengeli, sürdürülebilir ve rekabetçi Mangastik Pazar Yeri tarifesi:
 * - Satıcı komisyonu: %5 (en az 7,50 TL, en fazla 125,00 TL tavan)
 * - Alıcı güvence & ödeme altyapı bedeli: %4,9 + 4,90 TL (en fazla 79,00 TL tavan)
 * - Satıcı hatasında / iptalde alıcı güvence bedeli %100 iade edilir
 * - Elden teslimde satıcıya da alıcıya da %0 ücret
 */
export const MANGASTIK_FEE_RULES = {
  sellerRate: 0.05,
  sellerMinKurus: 750, // 7,50 TL
  sellerCapKurus: 12500, // 125,00 TL tavan
  buyerRate: 0.049,
  buyerFixedKurus: 490, // 4,90 TL
  buyerCapKurus: 7900, // 79,00 TL tavan
} as const;

/** Kitap/manga adedine göre sabit şeffaf anlaşmalı kargo tahmini (kuruş). */
export function estimateMangaShipping(volumeCount: number): { label: string; feeKurus: number } {
  const n = Math.max(1, Math.round(volumeCount));
  if (n <= 2) return { label: "Mini Manga Paketi (1–2 cilt)", feeKurus: 3990 };
  if (n <= 8) return { label: "Standart Set Paketi (3–8 cilt)", feeKurus: 5990 };
  return { label: "Koleksiyon Kolisi (9+ cilt)", feeKurus: 8990 };
}

export type MangastikFeeBreakdown = {
  itemPrice: number;
  sellerCommission: number;
  buyerProtectionFee: number;
  shippingFee: number;
  shippingLabel: string;
  sellerNet: number;
  buyerTotal: number;
};

/**
 * Mangastik İkinci El Pazar Yeri şeffaf ücret hesaplaması (tüm tutarlar kuruş).
 * - Güvenli kargolu işlem: Satıcı %5 (min 7,50 TL, tavan 125 TL) + Alıcı %4,9 + 4,90 TL (tavan 79 TL)
 * - Elden teslim: %0 satıcı, %0 alıcı
 */
export function calculateMangastikFees(
  priceKurus: number,
  volumeCount = 1,
  deliveryMethod: "kargo" | "elden" = "kargo",
  shippingPayer: "alici" | "satici" = "alici",
): MangastikFeeBreakdown {
  const itemPrice = Math.max(0, Math.round(priceKurus));
  if (deliveryMethod === "elden") {
    return {
      itemPrice,
      sellerCommission: 0,
      buyerProtectionFee: 0,
      shippingFee: 0,
      shippingLabel: "Elden teslim (kargo yok)",
      sellerNet: itemPrice,
      buyerTotal: itemPrice,
    };
  }
  const sellerCommission = itemPrice > 0
    ? Math.min(
        MANGASTIK_FEE_RULES.sellerCapKurus,
        Math.max(MANGASTIK_FEE_RULES.sellerMinKurus, Math.round(itemPrice * MANGASTIK_FEE_RULES.sellerRate)),
      )
    : 0;
  const buyerProtectionFee = itemPrice > 0
    ? Math.min(
        MANGASTIK_FEE_RULES.buyerCapKurus,
        MANGASTIK_FEE_RULES.buyerFixedKurus + Math.round(itemPrice * MANGASTIK_FEE_RULES.buyerRate),
      )
    : 0;
  const ship = estimateMangaShipping(volumeCount);
  const sellerNet = Math.max(0, itemPrice - sellerCommission - (shippingPayer === "satici" ? ship.feeKurus : 0));
  const buyerTotal = itemPrice + buyerProtectionFee + (shippingPayer === "alici" ? ship.feeKurus : 0);
  return {
    itemPrice,
    sellerCommission,
    buyerProtectionFee,
    shippingFee: ship.feeKurus,
    shippingLabel: ship.label,
    sellerNet,
    buyerTotal,
  };
}

/** Sıfır piyasa fiyatına göre hızlı satış için adil ikinci el fiyat aralığı önerir (kuruş). */
export function suggestFairUsedPrice(retailKurus: number | null, condition: MarketCondition, volumeCount = 1): { min: number; ideal: number; max: number } | null {
  if (!retailKurus || retailKurus <= 0) return null;
  const totalRetail = retailKurus * Math.max(1, volumeCount);
  const mult: Record<MarketCondition, [number, number, number]> = {
    sifir_gibi: [0.65, 0.72, 0.80],
    cok_iyi: [0.55, 0.64, 0.72],
    iyi: [0.45, 0.54, 0.62],
    okunmus: [0.35, 0.44, 0.52],
  };
  const [a, b, c] = mult[condition];
  const round5 = (k: number) => Math.max(2500, Math.round(k / 500) * 500);
  return { min: round5(totalRetail * a), ideal: round5(totalRetail * b), max: round5(totalRetail * c) };
}

export type AutoCopyInput = {
  seriesTitle: string;
  publisher?: string | null;
  author?: string | null;
  isSet: boolean;
  volumeSpec: string;
  condition: MarketCondition;
  conditionTags: string[];
  city: string;
  deliveryMode: DeliveryMode;
  shippingPayer: "alici" | "satici";
};

/** Seçilen katalog ve durum bilgilerinden SEO uyumlu, temiz ve dürüst ilan başlığı + açıklaması üretir. */
export function generateListingCopy(input: AutoCopyInput): { title: string; description: string } {
  const series = input.seriesTitle.trim();
  const spec = input.volumeSpec.trim() || (input.isSet ? "Manga Seti" : "1. Cilt");
  const cond = CONDITIONS[input.condition];
  const pubPart = input.publisher ? ` — ${input.publisher}` : "";
  const titleCore = input.isSet
    ? `${series} ${spec} Manga Seti${pubPart}`
    : `${series} ${spec} Manga${pubPart}`;
  const title = `${titleCore} (${cond.short})`.slice(0, 140);

  const lines: string[] = [];
  const origin = [input.author && `${input.author} imzalı`, input.publisher && `${input.publisher} basımı`].filter(Boolean).join(", ");
  lines.push(
    `${origin ? `${origin} ` : ""}${series} ${spec}${input.isSet ? " manga seti" : " manga cildi"} satılıktır.`,
  );
  lines.push(`Kondisyon: ${cond.label} — ${cond.desc}`);
  if (input.conditionTags.length > 0) {
    lines.push(`Öne çıkan detaylar: ${input.conditionTags.join(", ")}.`);
  }
  const shipNote = input.shippingPayer === "satici" ? "kargo benden (ücretsiz kargo)" : "anlaşmalı uygun manga kargosuyla";
  if (input.deliveryMode === "elden") {
    lines.push(`${input.city} içi elden teslim (%0 komisyon / kargo masrafı olmadan) yapılır.`);
  } else if (input.deliveryMode === "kargo") {
    lines.push(`Türkiye'nin her yerine özenli balonlu/karton paketleme ile ${shipNote} gönderilir.`);
  } else {
    lines.push(`${input.city} içi elden teslim veya Türkiye geneli özenli paketleme ile ${shipNote} gönderilir.`);
  }
  lines.push("Mangastik üzerinden teklif verebilir veya güvenle sipariş oluşturabilirsiniz.");
  return { title, description: lines.join("\n\n") };
}
