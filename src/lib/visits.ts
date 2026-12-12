import { createHash } from "node:crypto";

/** Bilinen bot, tarayıcı otomasyonu ve önizleme istemcileri. */
const BOT_RE =
  /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|embedly|quora link|whatsapp|telegram|discord|skype|preview|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|curl|wget|python|axios|node-fetch|go-http|java\/|okhttp|httpclient|scrapy|phantom|selenium|puppeteer|playwright/i;

export function isBot(ua: string | null | undefined): boolean {
  return !ua || ua.length < 20 || BOT_RE.test(ua);
}

export function deviceOf(ua: string): "mobile" | "tablet" | "desktop" {
  if (/ipad|tablet|(android(?!.*mobile))/i.test(ua)) return "tablet";
  if (/mobi|iphone|ipod|android/i.test(ua)) return "mobile";
  return "desktop";
}

/** Yalnızca site içi yolu alır: sorgu, parça ve yönetim/API yolları atılır. */
export function cleanPath(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const p = v.split(/[?#]/)[0].slice(0, 200);
  if (!/^\/[^\s\\]*$/.test(p) || p.startsWith("//")) return null;
  if (/^\/(yonetim|api|_next)(\/|$)/.test(p)) return null;
  return p.length > 1 ? p.replace(/\/+$/, "") : p;
}

/** Dış kaynağın yalnızca alan adını tutar (ör. google.com). Kendi sitemiz ve geçersiz değerler null. */
export function cleanReferrer(v: unknown, ownHost: string | null): string | null {
  if (typeof v !== "string" || !v) return null;
  try {
    const u = new URL(v);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    const own = (ownHost ?? "").split(":")[0].replace(/^www\./, "").toLowerCase();
    if (!host || host === own) return null;
    return host.slice(0, 100);
  } catch {
    return null;
  }
}

/** İstanbul saatine göre gün (YYYY-AA-GG). */
export function istanbulDay(d = new Date()): string {
  return new Date(d.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
}

/**
 * Günlük anonim ziyaretçi kimliği: IP + tarayıcı + gün + sunucu gizi üzerinden tek yönlü özet.
 * Ertesi gün aynı kişi farklı kimlik alır; IP geri çıkarılamaz.
 */
export function visitorId(ip: string, ua: string, day: string, secret: string): string {
  return createHash("sha256").update(`${secret}|${day}|${ip}|${ua}`).digest("base64url").slice(0, 16);
}
