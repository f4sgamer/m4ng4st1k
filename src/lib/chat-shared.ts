/**
 * Sohbet için saf yardımcılar (sunucu ve tarayıcıda çalışır, veritabanına dokunmaz).
 */

export const CHAT = {
  body: 2000,
  images: 4,
  pollOptions: 6,
  pollText: 120,
  pollOption: 60,
  uploadMb: 8,
  editHours: 24,
  mentions: 5,
} as const;

/* ---------- Genel odalar ---------- */

export const ROOMS = [
  { key: "genel", icon: "kahve", title: "Genel sohbet", body: "Selam! Burası herkesin takıldığı yer. Bugün ne okudun, ne aldın, neye sinirlendin? Anlat gitsin." },
  { key: "ne-okusam", icon: "pusula", title: "Ne okusam?", body: "Sevdiğin iki seriyi yaz, sıradakini birlikte bulalım." },
  { key: "firsatlar", icon: "indirim", title: "İndirim avcıları", body: "Yakaladığın indirimi, kargo müjdesini ve cüzdan yasını buraya bırak." },
  { key: "raflar", icon: "raf", title: "Rafını göster", body: "Raf, vitrin, yeni gelen kutu, ayraç… Fotoğrafını at, övelim." },
  { key: "anime", icon: "ekran", title: "Anime köşesi", body: "Sezon animeleri, uyarlamalar, açılış şarkıları. Spoiler verirken artı menüsündeki Spoiler seçeneğini kullan." },
] as const;

/* ---------- Mesaj ekleri ---------- */

export type Media =
  | { t: "img"; name: string; w: number; h: number }
  | { t: "gif"; id: string; w: number; h: number; from: string | null }
  | { t: "stk"; id: string }
  | { t: "manga"; href: string; title: string; sub: string; cover: string | null }
  | { t: "anket"; q: string; o: string[] };

/** Tarayıcının gönderdiği ek isteği; boyut, başlık, kapak gibi bilgileri sunucu kendisi doldurur. */
export type MediaInput =
  | { t: "img"; name: string }
  | { t: "gif"; id: string; from?: string | null }
  | { t: "stk"; id: string }
  | { t: "manga"; kind: "seri" | "manga"; slug: string }
  | { t: "anket"; q: string; o: string[] };

export const IMG_NAME = /^s-[0-9a-f]{24}\.webp$/;
export const GIF_ID = /^([a-z]{2,16})\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
export const imgUrl = (name: string) => `/api/sohbet/gorsel/${name}`;
export const gifUrl = (id: string) => `/api/sohbet/gif/${id}`;

const clean1 = (v: unknown, max: number) => (typeof v === "string" ? v.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, max) : "");
const SLUG = /^[a-z0-9-]{1,160}$/;

/** Gelen ek listesini doğrular; tanınmayan ya da bozuk her şey için null döner. */
export function parseMedia(v: unknown): MediaInput[] | null {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > CHAT.images) return null;
  const out: MediaInput[] = [];
  for (const x of v as Record<string, unknown>[]) {
    if (!x || typeof x !== "object") return null;
    if (x.t === "img" && typeof x.name === "string" && IMG_NAME.test(x.name)) out.push({ t: "img", name: x.name });
    else if (x.t === "gif" && typeof x.id === "string" && isGifId(x.id)) out.push({ t: "gif", id: x.id, from: clean1(x.from, 80) || null });
    else if (x.t === "stk" && typeof x.id === "string" && STICKERS.some((s) => s.id === x.id)) out.push({ t: "stk", id: x.id });
    else if (x.t === "manga" && (x.kind === "seri" || x.kind === "manga") && typeof x.slug === "string" && SLUG.test(x.slug)) out.push({ t: "manga", kind: x.kind, slug: x.slug });
    else if (x.t === "anket") {
      const q = clean1(x.q, CHAT.pollText);
      const o = Array.isArray(x.o) ? [...new Set(x.o.map((s) => clean1(s, CHAT.pollOption)).filter(Boolean))].slice(0, CHAT.pollOptions) : [];
      if (q.length < 3 || o.length < 2) return null;
      out.push({ t: "anket", q, o });
    } else return null;
  }
  // Birden fazla ek yalnızca görselde olur.
  if (out.length > 1 && out.some((m) => m.t !== "img")) return null;
  return out;
}

/* ---------- Mesaj biçimi (API ile tarayıcı arasında) ---------- */

export type Reaction = { e: string; n: number; me: boolean; who: string[] };
export type ChatMsg = {
  id: number; handle: string; pub: boolean; staff: boolean; mine: boolean;
  body: string; sp: number | null; at: number; edited: boolean; del: boolean;
  media: Media[]; re: { id: number; handle: string; text: string; mine: boolean } | null;
  rx: Reaction[]; own: number;
};
export type MsgPage = { items: ChatMsg[]; more: boolean; cursor: number };

export type RoomItem = {
  id: number; kind: string; icon: string | null; title: string; series: string | null; cover: string | null;
  last: { handle: string; text: string } | null; at: number; unread: number; muted: boolean; joined: boolean; pinned: boolean; locked: boolean; posts: number;
};

/** Sitenin açtığı sohbetlerde ilk mesajın yazarı. Kullanıcı adları küçük harfli olduğundan kimseyle çakışmaz. */
export const SITE_NAME = "Mangastik";

/** Bir ekin tek satırlık karşılığı (alıntı, oda listesi, bildirim). */
export function mediaLabel(m: Media[] | null | undefined): string {
  const f = m?.[0];
  if (!f) return "";
  if (f.t === "img") return m!.length > 1 ? `${m!.length} fotoğraf` : "Fotoğraf";
  if (f.t === "gif") return "GIF";
  if (f.t === "stk") return `Çıkartma: ${STICKERS.find((s) => s.id === f.id)?.text ?? ""}`;
  if (f.t === "manga") return `Manga: ${f.title}`;
  return `Anket: ${f.q}`;
}

/** Alıntı ve önizleme metni: spoiler ise içerik hiç gönderilmez; ||gizli|| parçalar kapatılır. */
export function snippet(body: string, media: Media[] | null | undefined, spoiler: number | null, max = 90): string {
  if (spoiler !== null) return "Spoiler";
  const text = plain(body);
  const label = mediaLabel(media);
  const s = text ? (label ? `${label} · ${text}` : text) : label;
  return s.length > max ? `${[...s].slice(0, max - 1).join("").trimEnd()}…` : s;
}

/** Biçim işaretlerini atar, spoiler parçalarını kapatır. */
export function plain(body: string): string {
  const walk = (n: Rich[]): string => n.map((x) => (typeof x === "string" ? x : x.t === "sp" ? "▒▒▒" : x.t === "at" ? `@${x.v}` : x.t === "a" || x.t === "code" ? x.v : walk(x.c))).join("");
  return walk(rich(body)).replace(/\s+/g, " ").trim();
}

/* ---------- Biçimli metin ---------- */

export type Rich =
  | string
  | { t: "b" | "i" | "s" | "sp"; c: Rich[] }
  | { t: "code"; v: string }
  | { t: "at"; v: string }
  | { t: "a"; v: string; href: string };

const TOKEN = /https?:\/\/[^\s<>]+|`[^`\n]+`|\|\|[\s\S]+?\|\||\*\*[^\n]+?\*\*|\*[^*\n]+\*|~~[^\n]+?~~|~[^~\n]+~|@[a-z0-9_-][a-z0-9._-]{1,22}[a-z0-9_-]|_[^_\n]+_/gi;
const validUrl = (s: string) => { try { return Boolean(new URL(s).hostname); } catch { return false; } };
const WORD = /[\p{L}\p{N}_]/u;

/** WhatsApp/Discord işaretleri: *kalın*, _italik_, ~üstü çizili~, `kod`, ||spoiler||, @kişi ve bağlantılar. HTML üretmez. */
export function rich(text: string, depth = 0): Rich[] {
  const out: Rich[] = [];
  let at = 0;
  const push = (s: string) => {
    if (!s) return;
    if (typeof out[out.length - 1] === "string") out[out.length - 1] += s;
    else out.push(s);
  };
  for (const m of text.matchAll(TOKEN)) {
    const i = m.index;
    if (i < at) continue;
    let tok = m[0];
    const prev = i ? text[i - 1] : "";
    const next = text[i + tok.length] ?? "";
    const c = tok[0];
    let node: Rich | null = null;
    if (/^https?:/i.test(tok)) {
      tok = tok.replace(/[.,!?;:'")\]]+$/, "");
      if (validUrl(tok)) node = { t: "a", v: tok.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, ""), href: tok };
    } else if (c === "@") {
      if (!WORD.test(prev) && !tok.includes("..")) node = { t: "at", v: tok.slice(1).toLowerCase() };
    } else if (c === "`") node = { t: "code", v: tok.slice(1, -1) };
    else if (depth < 3) {
      const n = tok.startsWith("||") || tok.startsWith("**") || tok.startsWith("~~") ? 2 : 1;
      const inner = tok.slice(n, -n);
      // "2*3*4" ya da "dosya_adi_v2" gibi kelime içi işaretler biçim sayılmaz.
      const edge = tok.startsWith("||") || (!WORD.test(prev) && !WORD.test(next));
      if (edge && inner.trim() && (c === "|" || (inner[0] !== " " && inner.at(-1) !== " "))) {
        node = { t: c === "|" ? "sp" : c === "*" ? "b" : c === "~" ? "s" : "i", c: rich(inner, depth + 1) };
      }
    }
    if (!node) continue;
    push(text.slice(at, i));
    out.push(node);
    at = i + tok.length;
  }
  push(text.slice(at));
  return out;
}

/** Mesajda etiketlenen kullanıcı adları (en çok CHAT.mentions kişi). */
export function mentions(text: string): string[] {
  const found = new Set<string>();
  const walk = (n: Rich[]) => n.forEach((x) => {
    if (typeof x === "string") return;
    if (x.t === "at") found.add(x.v);
    else if ("c" in x) walk(x.c);
  });
  walk(rich(text));
  return [...found].slice(0, CHAT.mentions);
}

/* ---------- Spoiler tahmini ---------- */

const SP_NOTICE = /^[^\p{L}]*(?:(?:dikkat|uyari|ufak|küçük|büyük|ağir|hafif|mini)[\s,:!.-]*)*spo(?:iler|yler|i)(?:\s+(?:uyarisi|alarmi|alert|içerir|içeriyor|var|geliyor|olabilir))?\s*(?:[:!)\]\n–—-]|\.{2,})(?=[\s\S]*\p{L})/u;
const SP_EVENT = /(?<!\p{L})(?:ölüyor?|öldü|ölmüş|ölecek|öldürüyor?|öldürdü|öldürmüş|öldürülüyor|öldürüldü|diriliyor|dirildi|(?:ihanet|intihar|kurban) (?:ediyor|etti|etmiş|edecek)|hayatini kaybe(?:diyor|tti)|(?:hain|katil|kötü|babasi|annesi|kardeşi|abisi|oğlu|kizi) çik(?:iyor|ti|miş)|final(?:in)?de|son (?:bölüm|cilt)(?:de|te|ünde))(?!\p{L})(?!\s+m[iuü](?!\p{L}))/u;
const SP_IDIOM = /(?<!\p{L})(?:(?:gülmekten|açliktan|sikintidan|sicaktan|soğuktan|meraktan|heyecandan)\s+öl|(?:telefon|şarj|bilgisayar|site|piyasa|cüzdan)\p{L}*\s+(?:öl|ihanet))/u;

/** Mesaj spoiler gibi mi duruyor? Kesin bilgi değil, kelimelere dayalı tahmindir; yazan kişi işareti kaldırabilir. ||gizli|| parçalar sayılmaz. */
export function looksSpoiler(body: string): boolean {
  const s = body.replace(/\|\|[\s\S]+?\|\|/g, " ").toLocaleLowerCase("tr").replace(/ı/g, "i");
  return SP_NOTICE.test(s) || (SP_EVENT.test(s) && !SP_IDIOM.test(s));
}

/* ---------- Emoji ---------- */

const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|[\u200d\ufe0f\u20e3]|[0-9#*]\ufe0f?\u20e3)+$/u;
const graphemes = (s: string) =>
  typeof Intl.Segmenter === "function" ? [...new Intl.Segmenter("tr", { granularity: "grapheme" }).segment(s)].map((x) => x.segment) : [...s];

/** Yalnızca 1–3 emojiden oluşan mesaj büyük gösterilir; değilse 0 döner. */
export function jumbo(text: string): number {
  const t = text.replace(/\s+/g, "");
  if (!t || t.length > 40 || !EMOJI_ONLY.test(t)) return 0;
  const n = graphemes(t).length;
  return n <= 3 ? n : 0;
}

/** Tek bir emoji mi (tepki olarak kaydedilebilir mi)? */
export const isEmoji = (v: unknown): v is string =>
  typeof v === "string" && v.length > 0 && v.length <= 24 && EMOJI_ONLY.test(v) && graphemes(v).length === 1;

export const QUICK = ["❤️", "😂", "🔥", "😮", "😭", "👍"] as const;

/* ---------- Çıkartmalar ---------- */

export type Sticker = { id: string; text: string; emoji: string; bg: string; ink: string; shape: "patlama" | "bulut" | "damga" | "balon"; anim: "zipla" | "salla" | "vur" | "sallan" };
export const STICKERS: readonly Sticker[] = [
  { id: "selam", text: "SELAM!", emoji: "👋", bg: "#ffd400", ink: "#15152b", shape: "balon", anim: "sallan" },
  { id: "haha", text: "HA HA HA", emoji: "🤣", bg: "#ffd400", ink: "#15152b", shape: "patlama", anim: "salla" },
  { id: "efsane", text: "EFSANE!", emoji: "⚡", bg: "#e1002d", ink: "#ffffff", shape: "patlama", anim: "vur" },
  { id: "nee", text: "NEEE?!", emoji: "😱", bg: "#5b2a86", ink: "#ffffff", shape: "patlama", anim: "salla" },
  { id: "gum", text: "GÜÜÜM!", emoji: "💥", bg: "#ff7a00", ink: "#15152b", shape: "patlama", anim: "vur" },
  { id: "aglarim", text: "AĞLARIM", emoji: "😭", bg: "#8fd0ff", ink: "#10284a", shape: "bulut", anim: "sallan" },
  { id: "kalbim", text: "KALBİM!", emoji: "💘", bg: "#ffb3c7", ink: "#56101f", shape: "bulut", anim: "zipla" },
  { id: "bircilt", text: "BİR CİLT DAHA", emoji: "📖", bg: "#0b4f9e", ink: "#ffffff", shape: "balon", anim: "zipla" },
  { id: "kargo", text: "KARGO GELDİ!", emoji: "📦", bg: "#00713d", ink: "#ffffff", shape: "patlama", anim: "zipla" },
  { id: "cuzdan", text: "CÜZDANIM…", emoji: "💸", bg: "#cbdec9", ink: "#143821", shape: "bulut", anim: "sallan" },
  { id: "indirim", text: "İNDİRİM!", emoji: "🏷️", bg: "#e1002d", ink: "#ffd400", shape: "patlama", anim: "vur" },
  { id: "spoiler", text: "SPOILER YOK!", emoji: "🙉", bg: "#15152b", ink: "#ffd400", shape: "damga", anim: "vur" },
  { id: "onay", text: "ONAYLANDI", emoji: "✅", bg: "#ffffff", ink: "#0f7a3a", shape: "damga", anim: "vur" },
  { id: "dokunma", text: "RAFIMA DOKUNMA", emoji: "😤", bg: "#ffffff", ink: "#e1002d", shape: "damga", anim: "salla" },
  { id: "uyku", text: "SON BÖLÜM… ZzZ", emoji: "😴", bg: "#c9c4f0", ink: "#2a2060", shape: "bulut", anim: "sallan" },
  { id: "katiliyorum", text: "AYNEN ÖYLE", emoji: "🤝", bg: "#ffffff", ink: "#15152b", shape: "balon", anim: "zipla" },
];

/* ---------- Anime GIF türleri ---------- */

/** [kaynaktaki tür, düğme adı, arama kelimeleri] */
export const GIF_CATS: readonly (readonly [string, string, string])[] = [
  ["laugh", "Kahkaha", "gül gülmek komik haha"], ["happy", "Mutlu", "sevinç neşe yaşasın"], ["cry", "Ağla", "üzgün ağlamak hüzün"],
  ["dance", "Dans", "kutlama oyna parti"], ["shocked", "Şok", "şaşkın inanamıyorum ne"], ["hug", "Sarıl", "sarılmak destek"],
  ["thumbsup", "Onay", "tamam aynen süper"], ["highfive", "Çak", "beşlik takım"], ["clap", "Alkış", "bravo tebrik"],
  ["facepalm", "Of ya", "olamaz pes utanç"], ["think", "Hmm", "düşün düşünmek"], ["confused", "Anlamadım", "karışık ne"],
  ["angry", "Sinir", "kızgın öfke"], ["pout", "Küstüm", "surat trip"], ["smug", "Bilmiş", "havalı sırıt"],
  ["wave", "Selam", "merhaba hoşça kal"], ["salute", "Emredersin", "selam saygı"], ["shrug", "Bilmem", "ne yapayım"],
  ["tableflip", "Masa devir", "sinir yeter"], ["punch", "Yumruk", "kavga vur"], ["run", "Koş", "kaç indirim"],
  ["sip", "İzliyorum", "çay dedikodu"], ["nom", "Ye", "yemek acıktım"], ["sleep", "Uyku", "gece uyu"],
  ["yawn", "Esne", "sıkıldım"], ["bored", "Sıkıldım", "bekle"], ["blush", "Utandım", "kızardı"], ["wink", "Göz kırp", "flört"],
  ["pat", "Aferin", "okşa"], ["nod", "Evet", "onayla"], ["nope", "Hayır", "olmaz"], ["yeet", "Fırlat", "at"], ["lurk", "Gözetle", "bak merak"], ["baka", "Baka!", "aptal"],
];
export const isGifCat = (c: string) => GIF_CATS.some(([k]) => k === c);
export function isGifId(id: string): boolean {
  const m = GIF_ID.exec(id);
  return Boolean(m && isGifCat(m[1]));
}

/* ---------- Tarih ---------- */

const TZ = "Europe/Istanbul";
const HM = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const DAY = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: TZ });
const LONG = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "long", timeZone: TZ });
const LONG_Y = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: TZ });
const SHORT = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: TZ });

export const clock = (ms: number) => HM.format(ms);
export const dayKey = (ms: number) => DAY.format(ms);
/** Gün ayracı: "Bugün", "Dün", "24 Aralık Perşembe" */
export function dayLabel(ms: number, now: number): string {
  const k = dayKey(ms);
  if (k === dayKey(now)) return "Bugün";
  if (k === dayKey(now - 86_400_000)) return "Dün";
  return now - ms > 300 * 86_400_000 ? LONG_Y.format(ms) : LONG.format(ms);
}
/** Oda listesi: bugünse saat, dünse "Dün", daha eskiyse kısa tarih */
export function listTime(ms: number, now: number): string {
  const k = dayKey(ms);
  return k === dayKey(now) ? clock(ms) : k === dayKey(now - 86_400_000) ? "Dün" : SHORT.format(ms);
}

/** Aynı kişinin 5 dakika içindeki mesajları tek grupta gösterilir. */
export const sameGroup = (a: ChatMsg | undefined, b: ChatMsg) =>
  Boolean(a && !a.del && !b.del && a.handle === b.handle && Math.abs(b.at - a.at) < 5 * 60_000 && dayKey(a.at) === dayKey(b.at));

/** Değişen mesajları listeye işler: aynı id güncellenir, yenisi sıraya girer. */
export function mergeMsgs(list: ChatMsg[], incoming: ChatMsg[]): ChatMsg[] {
  if (!incoming.length) return list;
  const map = new Map(list.map((m) => [m.id, m]));
  for (const m of incoming) map.set(m.id, m);
  return [...map.values()].sort((a, b) => a.id - b.id);
}
