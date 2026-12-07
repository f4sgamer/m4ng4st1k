/**
 * Kitaplık oyunlaştırması: rozetler, koleksiyoncu seviyesi ve bir sonraki hedef.
 * Saf fonksiyonlar; hem /kitapligim hem herkese açık /raf/[handle] sayfasında kullanılır.
 */

export type ShelfInsights = {
  owned: number;
  read: number;
  series: number;
  /** Rafındaki cilt sayısı serinin çıkan tüm ciltlerine eşit olan seriler */
  completeSeries: number;
  notes: number;
  ratings: number;
  genres: number;
  publishers: number;
  followers: number;
  isPublic: boolean;
  addedThisYear: number;
  addedThisMonth: number;
  /** Son 12 ay, eskiden yeniye: { ay: "2026-01", n } */
  monthly: { month: string; n: number }[];
  /** Topluluk: yayındaki cilt incelemeleri, aldığı "faydalı" oyları, yorumlar, kurucu üye (1/0) */
  reviews: number;
  helpful: number;
  posts: number;
  founder: number;
};

export type BadgeDef = {
  id: string;
  name: string;
  desc: string;
  icon: string;
  /** Rozet için ölçülen değer ve gereken eşik */
  metric: (s: ShelfInsights) => number;
  target: number;
  /** Kilidi açılmamış rozette hedefe teşvik cümlesi */
  nudge: (left: number) => string;
  tone: string;
};

export const BADGES: BadgeDef[] = [
  { id: "ilk-cilt", name: "İlk Cilt", desc: "Rafına ilk mangayı koydun", icon: "📗", metric: (s) => s.owned, target: 1, nudge: () => "Rafına ilk cildini ekle", tone: "#00713d" },
  { id: "on-cilt", name: "Raf Kurucusu", desc: "10 cilde ulaştın", icon: "🪵", metric: (s) => s.owned, target: 10, nudge: (n) => `${n} cilt daha ekle`, tone: "#b84300" },
  { id: "elli-cilt", name: "Cilt Avcısı", desc: "50 cilt toplandı", icon: "🏹", metric: (s) => s.owned, target: 50, nudge: (n) => `${n} cilt daha ekle`, tone: "#0b4f9e" },
  { id: "yuz-cilt", name: "Yüzler Kulübü", desc: "100 cilt barajı aşıldı", icon: "💯", metric: (s) => s.owned, target: 100, nudge: (n) => `${n} cilt daha ekle`, tone: "#b3152a" },
  { id: "ikiyuzelli", name: "Duvar Kütüphanesi", desc: "250 cilt — artık bir duvarın var", icon: "🏯", metric: (s) => s.owned, target: 250, nudge: (n) => `${n} cilt daha ekle`, tone: "#5b2a86" },
  { id: "bes-seri", name: "Seri Meraklısı", desc: "5 farklı seri", icon: "📚", metric: (s) => s.series, target: 5, nudge: (n) => `${n} yeni seriye başla`, tone: "#006d77" },
  { id: "yirmi-seri", name: "Seri Koleksiyoncusu", desc: "20 farklı seri", icon: "🗂️", metric: (s) => s.series, target: 20, nudge: (n) => `${n} yeni seriye başla`, tone: "#8a1c5a" },
  { id: "tam-seri", name: "Tamamlayıcı", desc: "Bir seriyi baştan sona tamamladın", icon: "👑", metric: (s) => s.completeSeries, target: 1, nudge: () => "Bir serinin tüm ciltlerini tamamla", tone: "#b8860b" },
  { id: "bes-tam", name: "Eksiksiz Koleksiyoncu", desc: "5 seri tam takım", icon: "🏆", metric: (s) => s.completeSeries, target: 5, nudge: (n) => `${n} seriyi daha tamamla`, tone: "#b8860b" },
  { id: "okur", name: "Sayfa Kurdu", desc: "25 cildi okundu olarak işaretledin", icon: "🐛", metric: (s) => s.read, target: 25, nudge: (n) => `${n} cildi okundu işaretle`, tone: "#3d4b54" },
  { id: "not", name: "Raf Günlükçüsü", desc: "5 seriye kişisel not yazdın", icon: "✍️", metric: (s) => s.notes, target: 5, nudge: (n) => `${n} seriye daha not yaz`, tone: "#7c2d12" },
  { id: "elestirmen", name: "Eleştirmen", desc: "10 seriye puan verdin", icon: "⭐", metric: (s) => s.ratings, target: 10, nudge: (n) => `${n} seriye daha puan ver`, tone: "#c2410c" },
  { id: "tur", name: "Tür Gezgini", desc: "6 farklı türden manga", icon: "🧭", metric: (s) => s.genres, target: 6, nudge: (n) => `${n} farklı türü dene`, tone: "#166534" },
  { id: "yayinevi", name: "Yayınevi Kaşifi", desc: "5 farklı yayınevinden cilt", icon: "🏷️", metric: (s) => s.publishers, target: 5, nudge: (n) => `${n} farklı yayınevi dene`, tone: "#1e3a8a" },
  { id: "vitrin", name: "Vitrin Sahibi", desc: "Rafını herkese açtın", icon: "🪟", metric: (s) => (s.isPublic ? 1 : 0), target: 1, nudge: () => "Rafını paylaşılabilir yap", tone: "#e1002d" },
  { id: "takipci", name: "İlk Hayran", desc: "Rafının ilk takipçisi geldi", icon: "💌", metric: (s) => s.followers, target: 1, nudge: () => "Rafını paylaş, ilk takipçini kazan", tone: "#db2777" },
  { id: "ilk-inceleme", name: "İlk İnceleme", desc: "Bir cildin baskısını değerlendirdin", icon: "🔎", metric: (s) => s.reviews, target: 1, nudge: () => "Kitaplığındaki bir cildi değerlendir", tone: "#0e7490" },
  { id: "baski-uzmani", name: "Baskı Uzmanı", desc: "10 cildin baskısını değerlendirdin", icon: "🖨️", metric: (s) => s.reviews, target: 10, nudge: (n) => `${n} cilt daha değerlendir`, tone: "#155e75" },
  { id: "cok-yardimci", name: "Çok Yardımcı", desc: "İncelemelerin 20 kez faydalı bulundu", icon: "🤝", metric: (s) => s.helpful, target: 20, nudge: (n) => `İncelemelerin ${n} kez daha faydalı bulunsun`, tone: "#047857" },
  { id: "sohbet", name: "Sohbet Ustası", desc: "Tartışmalara 25 yorum yazdın", icon: "💬", metric: (s) => s.posts, target: 25, nudge: (n) => `${n} yorum daha yaz`, tone: "#6d28d9" },
  { id: "kurucu", name: "Kurucu Üye", desc: "Topluluğun ilk günlerinde katkı verdin", icon: "🌱", metric: (s) => s.founder, target: 1, nudge: () => "Şubat 2027'ye kadar ilk yorumunu yaz, rozeti kap", tone: "#a16207" },
  { id: "populer", name: "Raf Fenomeni", desc: "10 takipçiye ulaştın", icon: "🔥", metric: (s) => s.followers, target: 10, nudge: (n) => `${n} takipçi daha kazan`, tone: "#dc2626" },
];

export type BadgeState = BadgeDef & { value: number; unlocked: boolean; pct: number; left: number };

export function badgeStates(s: ShelfInsights): BadgeState[] {
  return BADGES.map((b) => {
    const value = Math.max(0, b.metric(s));
    const left = Math.max(0, b.target - value);
    return { ...b, value, unlocked: left === 0, left, pct: Math.min(100, Math.round((value / b.target) * 100)) };
  });
}

/** Kilidi açılmamış rozetlerden hedefe en yakın olanı (yüzde olarak). */
export function nextBadge(states: BadgeState[]): BadgeState | null {
  const locked = states.filter((b) => !b.unlocked);
  if (!locked.length) return null;
  return locked.reduce((best, b) => (b.pct > best.pct || (b.pct === best.pct && b.left < best.left) ? b : best));
}

const LEVELS = [
  { at: 0, title: "Çaylak Okur" },
  { at: 60, title: "Raf Çırağı" },
  { at: 200, title: "Cilt Toplayıcı" },
  { at: 450, title: "Seri Avcısı" },
  { at: 800, title: "Kitaplık Ustası" },
  { at: 1400, title: "Koleksiyon Senpaisi" },
  { at: 2400, title: "Manga Efsanesi" },
  { at: 4000, title: "Kütüphane Sensei" },
];

export function collectorXp(s: ShelfInsights): number {
  return s.owned * 10 + s.series * 15 + s.completeSeries * 60 + s.read * 3 + s.notes * 20 + s.ratings * 5 + s.followers * 25 + (s.isPublic ? 30 : 0)
    + s.reviews * 15 + s.helpful * 5 + Math.min(s.posts, 200) * 3;
}

export type CollectorLevel = { level: number; title: string; xp: number; floor: number; next: number | null; nextTitle: string | null; pct: number };

export function collectorLevel(s: ShelfInsights): CollectorLevel {
  const xp = collectorXp(s);
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].at) i++;
  const floor = LEVELS[i].at;
  const nxt = LEVELS[i + 1] ?? null;
  return {
    level: i + 1,
    title: LEVELS[i].title,
    xp,
    floor,
    next: nxt?.at ?? null,
    nextTitle: nxt?.title ?? null,
    pct: nxt ? Math.round(((xp - floor) / (nxt.at - floor)) * 100) : 100,
  };
}

/** Yıllık hedefe göre "zamanında mısın" hesabı: yılın geçen kısmına oranla beklenen cilt. */
export function goalPace(goal: number, done: number, now = new Date()): { expected: number; ahead: number } {
  const start = Date.UTC(now.getUTCFullYear(), 0, 1);
  const end = Date.UTC(now.getUTCFullYear() + 1, 0, 1);
  const expected = Math.round((goal * (now.getTime() - start)) / (end - start));
  return { expected, ahead: done - expected };
}
