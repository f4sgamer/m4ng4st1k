/** Mevsim ve özel gün temaları: takvim hesabı (saf fonksiyonlar, veritabanı yok). */

export const SEASONS = {
  yilbasi: { label: "Yılbaşı", when: "15 Aralık – 3 Ocak", look: "Işık dizisi, kırmızı şapka, kar; 1 Ocak'ta konfeti" },
  kis: { label: "Kış", when: "1 – 14 Aralık, 4 Ocak – Şubat sonu", look: "Buz saçakları, seyrek kar, buz mavisi" },
  ilkbahar: { label: "İlkbahar", when: "Mart ve Mayıs", look: "Papatyalı sarmaşık, lale, uçuşan papatyalar" },
  yaz: { label: "Yaz", when: "1 Haziran – 31 Ağustos", look: "Güneş, karpuz dilimleri, rüzgâr çanları, baloncuklar" },
  sonbahar: { label: "Sonbahar", when: "1 Eylül – 30 Kasım", look: "Akçaağaç dalları, düşen kızıl yapraklar" },
  ramazan: { label: "Ramazan", when: "Ramazan ayı boyunca", look: "Fenerler, hilal, gece laciverti ve altın" },
  bayram: { label: "Bayram", when: "Ramazan ve Kurban Bayramı günleri", look: "Renkli flamalar ve bayram şekerleri" },
  sakura: { label: "Sakura", when: "20 Mart – 30 Nisan", look: "Çiçekli dallar, düşen kiraz yaprakları" },
  cadilar: { label: "Cadılar Bayramı", when: "24 – 31 Ekim", look: "Balkabakları, yarasalar, mor ve turuncu" },
} as const;

export type SeasonKey = keyof typeof SEASONS;
export const SEASON_KEYS = Object.keys(SEASONS) as SeasonKey[];
export const isSeasonKey = (v: unknown): v is SeasonKey => typeof v === "string" && Object.hasOwn(SEASONS, v);

export type SeasonSettings = {
  /** "auto" | "off" | tema anahtarı */
  mode: "auto" | "off" | SeasonKey;
  /** Elle seçimin son günü (dahil); geçince otomatiğe döner. Boşsa süresiz. */
  until: string | null;
  /** Kar, yaprak gibi hareketli parçalar */
  effects: boolean;
  /** Otomatik takvimde atlanan temalar */
  disabled: SeasonKey[];
};
export const DEFAULT_SEASON: SeasonSettings = { mode: "auto", until: null, effects: true, disabled: [] };

/** `piece`: düşen parçanın görseli; kapalıysa null. */
export type Season = { key: SeasonKey; message: string | null; piece: string | null };

const hijriFmt = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { day: "numeric", month: "numeric", timeZone: "UTC" });

/**
 * Hicri ay ve gün. Ümmü'l-Kura takvimi 2027'de Diyanet takvimiyle birebir aynıdır;
 * sonraki yıllarda bir gün kayarsa yönetim panelinden elle düzeltilir.
 */
function hijri(date: string): { month: number; day: number } {
  const p = hijriFmt.formatToParts(new Date(`${date}T12:00:00Z`));
  const get = (t: string) => Number(p.find((x) => x.type === t)?.value);
  return { month: get("month"), day: get("day") };
}

/** Verilen günde (YYYY-AA-GG) takvime göre geçerli temalar, öncelik sırasıyla: özel gün mevsimden önce gelir. */
function candidates(date: string): SeasonKey[] {
  const md = date.slice(5);
  const h = hijri(date);
  const out: SeasonKey[] = [];
  if ((h.month === 10 && h.day <= 3) || (h.month === 12 && h.day >= 10 && h.day <= 13)) out.push("bayram");
  if (md >= "12-31" || md === "01-01") out.push("yilbasi");
  if (h.month === 9) out.push("ramazan");
  if (md >= "12-15" || md <= "01-03") out.push("yilbasi");
  if (md >= "10-24" && md <= "10-31") out.push("cadilar");
  if (md >= "03-20" && md <= "04-30") out.push("sakura");
  if (md >= "12-01" || md <= "02-29") out.push("kis");
  else if (md <= "05-31") out.push("ilkbahar");
  else if (md <= "08-31") out.push("yaz");
  else out.push("sonbahar");
  return out;
}

export function autoSeason(date: string, disabled: readonly SeasonKey[] = []): SeasonKey | null {
  return candidates(date).find((k) => !disabled.includes(k)) ?? null;
}

function message(key: SeasonKey, date: string): string | null {
  switch (key) {
    case "yilbasi": return date.slice(5) <= "01-03" ? `Mutlu yıllar! Hoş geldin ${date.slice(0, 4)}` : "Yeni yıla yeni ciltlerle";
    case "ramazan": return "Hoş geldin Ramazan";
    case "bayram": {
      const m = hijri(date).month;
      return m === 10 ? "Ramazan Bayramın kutlu olsun" : m === 12 ? "Kurban Bayramın kutlu olsun" : "İyi bayramlar";
    }
    case "sakura": return "Sakura mevsimi geldi";
    case "ilkbahar": return "Bahar geldi, raflar çiçek açtı";
    case "yaz": return "Yaz okumaları başladı";
    case "sonbahar": return "Çay, battaniye, manga";
    case "cadilar": return "Korku rafının tam zamanı";
    case "kis": return null;
  }
}

export function describeSeason(key: SeasonKey, date: string, effects = true): Season {
  const confetti = key === "yilbasi" && date.slice(5) <= "01-03";
  return { key, message: message(key, date), piece: effects ? (confetti ? "konfeti" : key) : null };
}

/** Süresi dolan elle seçim otomatik sayılır. */
export function effectiveMode(s: SeasonSettings, date: string): SeasonSettings["mode"] {
  return s.mode !== "auto" && s.until && s.until < date ? "auto" : s.mode;
}

export function resolveSeason(s: SeasonSettings, date: string): Season | null {
  const mode = effectiveMode(s, date);
  const key = mode === "off" ? null : mode === "auto" ? autoSeason(date, s.disabled) : mode;
  return key && describeSeason(key, date, s.effects);
}

/** Otomatik takvimin önümüzdeki dönemleri. */
export function upcomingSeasons(from: string, disabled: readonly SeasonKey[] = [], days = 365) {
  const out: { key: SeasonKey; start: string; end: string }[] = [];
  const t0 = Date.parse(`${from}T12:00:00Z`);
  let prev: SeasonKey | null = null;
  for (let i = 0; i < days; i++) {
    const date = new Date(t0 + i * 86_400_000).toISOString().slice(0, 10);
    const key = autoSeason(date, disabled);
    if (key && key === prev) out[out.length - 1].end = date;
    else if (key) out.push({ key, start: date, end: date });
    prev = key;
  }
  return out;
}

/** Süslerin gösterilmediği yerler: sohbet, yönetim, hesap ve ilan işlemleri. */
export const seasonAllowed = (pathname: string) =>
  !/^\/(yonetim|sohbet|tartisma|ikinci-el|giris|kayit|hesap|sifre|dogrula|tara)(\/|$)/.test(pathname);
