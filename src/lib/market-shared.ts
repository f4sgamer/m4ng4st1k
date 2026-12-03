/** İstemci ve sunucuda ortak kullanılan Mangastik İkinci El Pazar Yeri kuralları, komisyon hesaplayıcı ve otomatik ilan metni üretici. */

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

export const MANGASTIK_FEE_RULES = {
  sellerRate: 0, // Bireysel satıcılardan %0 komisyon!
  buyerRate: 0.049, // %4,9 alıcı güvence & ödeme altyapı bedeli
  buyerMinKurus: 990, // En az 9,90 TL
  buyerCapKurus: 4900, // En fazla 49,00 TL tavan (yüksek tutarlı setlerde dev avantaj!)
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
 * - Satıcı komisyonu: %0 (gizli Bestseller/Profesyonel kesintisi yok)
 * - Alıcı güvencesi (kargolu): %4,9 (min 9,90 TL, max 49,00 TL tavan) — satıcı hatasında %100 iade garantili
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
  const buyerProtectionFee = itemPrice > 0
    ? Math.min(MANGASTIK_FEE_RULES.buyerCapKurus, Math.max(MANGASTIK_FEE_RULES.buyerMinKurus, Math.round(itemPrice * MANGASTIK_FEE_RULES.buyerRate)))
    : 0;
  const ship = estimateMangaShipping(volumeCount);
  const sellerCommission = 0;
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

export type CompetitorQuote = {
  id: "mangastik" | "dolap" | "gardrops" | "sahibinden" | "letgo";
  name: string;
  sellerCommission: number;
  sellerShipping: number;
  sellerNet: number;
  buyerFee: number;
  buyerShipping: number;
  buyerTotal: number;
  totalPlatformCut: number;
  refundsBuyerFeeOnReturn: boolean;
  note: string;
};

/**
 * 2026 güncel resmi tarifelerle Mangastik vs Türkiye'deki 4 büyük ikinci el platformu karşılaştırması.
 * Tüm tutarlar kuruş cinsindendir.
 */
export function compareCompetitors(priceKurus: number, volumeCount = 1): CompetitorQuote[] {
  const p = Math.max(3000, Math.round(priceKurus));
  const tl = p / 100;
  const n = Math.max(1, Math.round(volumeCount));

  // 1. Mangastik (kargolu, alıcı ödemeli standart)
  const mg = calculateMangastikFees(p, n, "kargo", "alici");

  // 2. Dolap (Ekim 2026 resmi tarifesi: <100 TL 20 TL, 100-9999 TL %15 bireysel; Alıcı koruma <100 TL 15 TL, 100-499 %5, 500+ %10; Kargo <250 alıcı, 250-400 paylaşım, 400+ satıcı)
  const dolapSellerComm = tl < 100 ? 2000 : tl >= 10000 ? 200000 : Math.round(p * 0.15);
  const dolapBuyerFee = tl < 100 ? 1500 : tl < 500 ? Math.round(p * 0.05) : Math.round(p * 0.1);
  const dolapSmall = n <= 2;
  const dolapShipBuyer = tl < 250 ? (dolapSmall ? 3999 : 13599) : tl < 400 ? 2999 : 0;
  const dolapShipSeller = tl < 250 ? 0 : tl < 400 ? (dolapSmall ? 2999 : 10599) : (dolapSmall ? 5099 : 13599);

  // 3. Gardrops (2026 resmi tarifesi: Standart satıcı %0, Alıcı koruma 74,99 TL + %6, PTT kargo koruma içinde)
  const gardropsBuyerFee = 7499 + Math.round(p * 0.06);

  // 4. Sahibinden S-Param Güvende (2026 bireysel satıcı işlem bedeli + Kitap/Dergi alıcı hizmet bedeli, 2 desi altı ücretsiz kargo)
  const shSellerComm = tl <= 500 ? Math.round(p * 0.15) : tl <= 1500 ? Math.round(p * 0.1) : tl <= 10000 ? Math.round(p * 0.04) : 90000;
  const shBuyerFee = tl <= 250 ? 7000 : tl <= 500 ? 4500 : tl <= 4490 ? Math.round(p * 0.065) : tl <= 10000 ? 33000 : Math.round(p * 0.05);

  // 5. Letgo Cüzdanım Güvende (Kasım 2026 resmi tarifesi: Satıcı <1500 %10, 1500-4999 %5, 5000-9999 %4; Alıcı <500 69 TL, 500-1499 %11, 1500-4999 %10)
  const lgSellerComm = tl < 1500 ? Math.round(p * 0.1) : tl < 5000 ? Math.round(p * 0.05) : tl < 10000 ? Math.round(p * 0.04) : 89900;
  const lgBuyerFee = tl < 500 ? 6900 : tl < 1500 ? Math.round(p * 0.11) : tl < 5000 ? Math.round(p * 0.1) : Math.round(p * 0.09);
  const lgShipBuyer = tl < 500 ? 4990 : 0;

  return [
    {
      id: "mangastik",
      name: "Mangastik",
      sellerCommission: 0,
      sellerShipping: 0,
      sellerNet: mg.sellerNet,
      buyerFee: mg.buyerProtectionFee,
      buyerShipping: mg.shippingFee,
      buyerTotal: mg.buyerTotal,
      totalPlatformCut: mg.buyerProtectionFee,
      refundsBuyerFeeOnReturn: true,
      note: "Satıcıya %0 komisyon, alıcıya max 49 TL tavanlı güvence (iadede %100 geri ödenir). Elden teslimde tamamen %0.",
    },
    {
      id: "dolap",
      name: "Dolap",
      sellerCommission: dolapSellerComm,
      sellerShipping: dolapShipSeller,
      sellerNet: Math.max(0, p - dolapSellerComm - dolapShipSeller),
      buyerFee: dolapBuyerFee,
      buyerShipping: dolapShipBuyer,
      buyerTotal: p + dolapBuyerFee + dolapShipBuyer,
      totalPlatformCut: dolapSellerComm + dolapBuyerFee,
      refundsBuyerFeeOnReturn: false,
      note: "Satıcıdan %15 (prof. %18) + alıcıdan %5–%10 koruma + 400 TL üstü kargo satıcıdan kesilir. İadede koruma iade edilmez.",
    },
    {
      id: "gardrops",
      name: "Gardrops",
      sellerCommission: 0,
      sellerShipping: 0,
      sellerNet: p,
      buyerFee: gardropsBuyerFee,
      buyerShipping: 0,
      buyerTotal: p + gardropsBuyerFee,
      totalPlatformCut: gardropsBuyerFee,
      refundsBuyerFeeOnReturn: false,
      note: "Alıcıdan 74,99 TL + %6 koruma ücreti alır (küçük fiyatlı mangalarda ürüne yakın ek yük). İadede koruma iade edilmez.",
    },
    {
      id: "sahibinden",
      name: "Sahibinden (Param Güvende)",
      sellerCommission: shSellerComm,
      sellerShipping: 0,
      sellerNet: Math.max(0, p - shSellerComm),
      buyerFee: shBuyerFee,
      buyerShipping: 0,
      buyerTotal: p + shBuyerFee,
      totalPlatformCut: shSellerComm + shBuyerFee,
      refundsBuyerFeeOnReturn: false,
      note: "Hem satıcıdan %15'e kadar işlem bedeli hem alıcıdan 70 TL / %6,5 hizmet bedeli alır. Bireysel iadede hizmet bedeli yanar.",
    },
    {
      id: "letgo",
      name: "Letgo (Cüzdanım Güvende)",
      sellerCommission: lgSellerComm,
      sellerShipping: 0,
      sellerNet: Math.max(0, p - lgSellerComm),
      buyerFee: lgBuyerFee,
      buyerShipping: lgShipBuyer,
      buyerTotal: p + lgBuyerFee + lgShipBuyer,
      totalPlatformCut: lgSellerComm + lgBuyerFee,
      refundsBuyerFeeOnReturn: false,
      note: "Satıcıdan %10'a kadar komisyon + alıcıdan 69 TL / %11 hizmet bedeli + kargo keser. İadede hizmet bedeli iade edilmez.",
    },
  ];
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
