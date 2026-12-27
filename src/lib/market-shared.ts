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

export const OFFER_STATUS_LABELS: Record<string, string> = {
  pending: "Bekliyor",
  countered: "Karşı teklif",
  accepted: "Kabul edildi",
  rejected: "Reddedildi",
  cancelled: "Geri çekildi",
  expired: "Süresi doldu",
  used: "Satın alındı",
};

export const LISTING_STATUS_LABELS: Record<string, string> = {
  active: "Yayında",
  reserved: "Rezerve",
  sold: "Satıldı",
  expired: "Süresi doldu",
  removed: "Kaldırıldı",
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
/** Pakette kargo, kargosunu alıcının ödediği ilanların cilt sayısına göre alınır; hepsi satıcıdansa ücret yoktur. */
export function bundleShipping(items: { volumeCount: number; shippingPayer: "alici" | "satici" }[]): { volumes: number; payer: "alici" | "satici" } {
  const paid = items.filter((i) => i.shippingPayer === "alici");
  return { volumes: (paid.length ? paid : items).reduce((a, i) => a + i.volumeCount, 0), payer: paid.length ? "alici" : "satici" };
}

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

/* ======================================================================
 * GELİR MODELİ — Öne çıkarma (doping), Pro Dükkan, bakiye yükleme
 * Tüm tutarlar kuruştur. Komisyon tarifesi (yukarıda) herkes için aynıdır;
 * ücretli ürünler yalnızca görünürlük ve satıcı araçları satar.
 * ====================================================================== */

export type PromotionKind = "vitrin" | "ust_sira" | "vurgu" | "seri" | "yenile";

export type PromotionPackage = {
  key: string;
  label: string;
  desc: string;
  kinds: PromotionKind[];
  days: number;
  priceKurus: number;
  /** Paketsiz alındığında toplam fiyat (indirimi göstermek için) */
  listKurus?: number;
  badge?: string;
};

export const PROMOTION_PACKAGES: PromotionPackage[] = [
  {
    key: "vitrin",
    label: "Ana Sayfa Vitrini",
    desc: "İlanın Mangastik ana sayfasındaki İkinci El Vitrini'nde 7 gün boyunca görünür. Ana sayfada başka türlü ilan gösterilmez; yer sayısı sınırlıdır.",
    kinds: ["vitrin"],
    days: 7,
    priceKurus: 14900,
    badge: "En çok görüntülenme",
  },
  {
    key: "ust_sira",
    label: "Aramalarda Üst Sıra",
    desc: "7 gün boyunca İkinci El Pazarı ve şehir sayfalarındaki Öne Çıkanlar şeridinde, filtreye uyan aramaların en üstünde gösterilir.",
    kinds: ["ust_sira"],
    days: 7,
    priceKurus: 4900,
  },
  {
    key: "seri",
    label: "Seri Sayfası Vitrini",
    desc: "7 gün boyunca ilgili serinin sayfasında (ör. /seri/one-piece) ikinci el kutusunun en başında görünür. Seriyi zaten arayan alıcıya ulaşır.",
    kinds: ["seri"],
    days: 7,
    priceKurus: 3900,
  },
  {
    key: "vurgu",
    label: "Renkli Vurgu Çerçevesi",
    desc: "7 gün boyunca ilan kartın sarı çerçeve ve “Öne Çıkan” etiketiyle listede dikkat çeker.",
    kinds: ["vurgu"],
    days: 7,
    priceKurus: 1900,
  },
  {
    key: "yenile",
    label: "Yenile (En Üste Taşı)",
    desc: "İlanını tek seferde “En yeni ilanlar” sıralamasının en üstüne taşır. Pro Dükkan üyelerine her ay 4 ücretsiz yenileme.",
    kinds: ["yenile"],
    days: 0,
    priceKurus: 990,
  },
  {
    key: "super",
    label: "Süper Paket",
    desc: "Ana Sayfa Vitrini + Aramalarda Üst Sıra + Seri Sayfası + Renkli Vurgu + 1 Yenileme. 7 gün boyunca maksimum görünürlük.",
    kinds: ["vitrin", "ust_sira", "seri", "vurgu", "yenile"],
    days: 7,
    priceKurus: 19900,
    listKurus: 14900 + 4900 + 3900 + 1900 + 990,
    badge: "%25 avantajlı",
  },
  {
    key: "hizli",
    label: "Hızlı Satış Paketi",
    desc: "Aramalarda Üst Sıra + Renkli Vurgu + 1 Yenileme. Ana sayfa olmadan hızlı satış isteyenler için.",
    kinds: ["ust_sira", "vurgu", "yenile"],
    days: 7,
    priceKurus: 5900,
    listKurus: 4900 + 1900 + 990,
  },
];

export const PROMOTION_LABELS: Record<PromotionKind, string> = {
  vitrin: "Ana Sayfa Vitrini",
  ust_sira: "Üst Sıra",
  vurgu: "Vurgu",
  seri: "Seri Vitrini",
  yenile: "Yenileme",
};

/** Aynı anda ana sayfa vitrininde yer alabilecek en fazla ilan sayısı (kıtlık = değer). */
export const HOME_SHOWCASE_SLOTS = 12;

export const PRO_PLANS = {
  aylik: { label: "Aylık Pro Dükkan", days: 30, priceKurus: 14900 },
  yillik: { label: "Yıllık Pro Dükkan", days: 365, priceKurus: 149000 },
} as const;
export type ProPlan = keyof typeof PRO_PLANS;

/** Pro Dükkan avantajları (fiyat sayfasında ve cüzdanda gösterilir). */
export const PRO_PERKS = [
  "Kendi dükkan adın, açıklaman ve “Pro Dükkan” rozetiyle satıcı sayfası",
  "Her ay 4 ücretsiz Yenileme (en üste taşıma)",
  "Sınırsız aktif ilan (ücretsiz hesaplarda 30)",
  "Favoriye ekleyenlere tek tıkla özel fiyat teklifi gönderme",
  "Detaylı satış istatistikleri: görüntülenme, favori, teklif ve dönüşüm",
  "Toplu fiyat güncelleme; kitaplıktan tek seferde 50 cilde kadar toplu ilan (ücretsiz hesapta 10)",
  "Komisyon herkes için aynı kalır: gizli tarife değişikliği yok",
] as const;

/** Bakiye yükleme seçenekleri ve yükleme bonusu (yüksek yüklemeyi teşvik eder). */
export const TOPUP_OPTIONS_KURUS = [10000, 25000, 50000, 100000] as const;
export function topupBonus(amountKurus: number): number {
  if (amountKurus >= 100000) return Math.round(amountKurus * 0.15);
  if (amountKurus >= 50000) return Math.round(amountKurus * 0.1);
  if (amountKurus >= 25000) return Math.round(amountKurus * 0.05);
  return 0;
}
export const TOPUP_MIN_KURUS = 5000;
export const TOPUP_MAX_KURUS = 2_000_000;

/* ---------- Limitler ve süreler ---------- */
export const MARKET_LIMITS = {
  /** Ücretsiz hesap aktif ilan sınırı */
  freeActiveListings: 30,
  /** Pro Dükkan aktif ilan sınırı */
  proActiveListings: 1000,
  /** Henüz tamamlanmış satışı olmayan ve 7 günden yeni hesaplar */
  newSellerActiveListings: 5,
  newSellerMaxPriceKurus: 250000,
  /** İlan yayın süresi (gün); dolunca ücretsiz yenilenebilir */
  listingDays: 60,
  /** Satıcı bu kadar gün içinde kargolamazsa sipariş otomatik iptal */
  shipDeadlineDays: 4,
  /** Elden teslim rezervasyonu bu süre içinde tamamlanmazsa iptal */
  handoverDeadlineDays: 7,
  /** Kargolanan sipariş bu süre içinde itiraz edilmezse otomatik onay */
  autoCompleteDays: 10,
  /** Bekleyen teklif süresi (saat) */
  offerPendingHours: 72,
  /** Kabul edilen teklifle satın alma süresi (saat) */
  offerAcceptedHours: 48,
  /** Şu kadar farklı şikayette ilan incelemeye alınır */
  reportThreshold: 3,
  /** Pro aylık ücretsiz yenileme */
  proFreeBumps: 4,
} as const;

export const REPORT_REASONS = {
  sahte: "Sahte / korsan baskı",
  yaniltici: "Yanıltıcı kondisyon veya fotoğraf",
  disari: "Site dışında ödeme / iletişim istiyor",
  yasak: "Uygunsuz veya yasaklı içerik",
  mukerrer: "Mükerrer ilan",
  diger: "Diğer",
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;

export const DISPUTE_REASONS = {
  gelmedi: "Ürün hiç ulaşmadı",
  hasarli: "Kargoda hasar gördü",
  farkli: "İlandan farklı ürün / kondisyon",
  eksik: "Eksik cilt / parça",
  diger: "Diğer",
} as const;
export type DisputeReason = keyof typeof DISPUTE_REASONS;

/** Elden teslim için güvenli buluşma önerileri. */
export const SAFE_MEETUP_TIPS = [
  "Kalabalık ve kameralı yerlerde buluş: AVM girişi, metro/otobüs istasyonu, kütüphane veya kafe.",
  "Ödemeyi ürünü kontrol ettikten sonra yap; kondisyonu ilan fotoğraflarıyla karşılaştır.",
  "Kapora veya ön ödeme isteyen, site dışına (WhatsApp vb.) taşımaya çalışan kullanıcıları bildir.",
] as const;

/**
 * Mesajlardaki telefon, e-posta, IBAN ve sosyal medya kullanıcı adlarını maskeler.
 * Amaç: ödemenin site dışına taşınmasını ve dolandırıcılığı engellemek.
 */
export function maskContactInfo(input: string): { text: string; masked: boolean } {
  let masked = false;
  const hide = (re: RegExp, s: string) => s.replace(re, () => {
    masked = true;
    return "[gizlendi]";
  });
  let t = input;
  t = hide(/\bTR\s?\d{2}(?:[\s-]?\d{4}){5}[\s-]?\d{2}\b/gi, t); // IBAN
  t = hide(/[A-Z0-9._%+-]+\s?(?:@|\(at\)|\[at\])\s?[A-Z0-9.-]+\s?(?:\.|\(dot\)|\[dot\])\s?[A-Z]{2,}/gi, t); // e-posta
  t = hide(/(?:\+?9\s?0[\s.-]*)?\(?0?\s?5\d{2}\)?[\s.-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2}/g, t); // TR cep
  t = hide(/(?:\b(?:sıfır|bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz)\b[\s,.-]*){7,}/gi, t); // yazıyla numara
  t = hide(/(?:^|\s)@[a-z0-9._]{3,30}\b/gi, t); // @kullanıcı
  t = hide(/\b(?:wa\.me|t\.me|instagram\.com|ig\.me|telegram\.me)\/\S+/gi, t);
  t = hide(/\b(?:whats\s?app|watsap|vatsap|telegram|insta(?:gram)?|dm)\b[^\n]{0,24}\d{4,}/gi, t);
  return { text: t, masked };
}

/** Paket (aynı satıcıdan çoklu ilan) indirimi. */
export function bundleDiscountKurus(itemsTotal: number, itemCount: number, bundleMin: number, bundlePct: number): number {
  if (bundleMin < 2 || bundlePct <= 0 || itemCount < bundleMin) return 0;
  const pct = Math.min(30, Math.max(0, bundlePct));
  return Math.round((itemsTotal * pct) / 100);
}

/** Kupon indirimi: "guvence" kuponu alıcı güvence bedelinden yüzde düşer. */
export function couponDiscountKurus(buyerProtectionFee: number, pct: number): number {
  return Math.min(buyerProtectionFee, Math.round((buyerProtectionFee * Math.min(100, Math.max(0, pct))) / 100));
}

export function slugCity(city: string): string {
  return city
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
export function cityFromSlug(slug: string): string | null {
  return (TURKEY_CITIES as readonly string[]).find((c) => slugCity(c) === slug) ?? null;
}

