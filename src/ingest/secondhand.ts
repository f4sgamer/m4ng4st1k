import * as cheerio from "cheerio";
import { eq, sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import * as s from "@/db/schema";
import { fold, fuzzyScore, slugify } from "@/lib/text";
import { parsePrice, clean } from "./adapters";
import { BlockedError, PoliteClient } from "./http";
import { parseTitle } from "./parse";

export const SECONDHAND_PLATFORMS = {
  sahibinden: "Sahibinden",
  letgo: "Letgo",
  dolap: "Dolap",
  gardrops: "Gardrops",
  diger: "Diğer",
} as const;
export type SecondhandPlatform = keyof typeof SECONDHAND_PLATFORMS;

export type RawSecondhand = {
  platform: SecondhandPlatform;
  externalId: string;
  url: string;
  title: string;
  description?: string | null;
  price?: number | null;
  city?: string | null;
  condition?: string | null;
  imageUrl?: string | null;
};

export type CatalogSeriesRef = { id: number; title: string; aliases: string[] };

export type SecondhandClassification =
  | { ok: false; reason: string }
  | { ok: true; seriesId: number | null; volumeNumber: number | null; matchSource: "title" | "description" | "unlisted"; unlisted: boolean };

/** Başlık veya açıklamada bunlar varsa ilan siteye KESİNLİKLE eklenmez. */
const EXCLUDE_PHRASES = [
  "ozel ilan",
  "kisiye ozel",
  "bu ilani satin almayin",
  "ilani satin almayin",
  "satin almayiniz",
  "satin almayin",
  "satilik degildir",
  "satilik degil",
  "rezerve",
  "rezervedir",
  "ayrildi",
  "ornek ilan",
  "kargo ilani",
  "fiyat temsilidir",
  "temsili fiyat",
  "bos ilan",
  "kapora",
  "sadece takas",
  "takas ilani",
];

/** Başlık yalnızca genel ifadeyse açıklamaya inmek için ipucu. */
const MANGA_HINT = /\b(manga|cizgi roman|cilt|shonen|seinen|shoujo|manhwa|webtoon|gerekli seyler|athica|marmara cizgi|akil celen|komikseyler|kayip kita|kurukafa|tokyo manga)\b/;

export function isExcludedSecondhand(title: string, description?: string | null): boolean {
  const hay = ` ${fold(`${title} ${description ?? ""}`)} `;
  return EXCLUDE_PHRASES.some((p) => hay.includes(` ${p} `));
}

function findSeriesInText(rawText: string, catalog: CatalogSeriesRef[], allowFuzzy: boolean): { seriesId: number; volumeNumber: number | null } | null {
  const hay = ` ${fold(rawText)} `;
  if (hay.trim().length < 2) return null;

  // 1. Önce en uzun tam kelime dizisi eşleşmesi (ör. "One Piece" > "One").
  let bestExact: { id: number; len: number } | null = null;
  for (const s of catalog) {
    for (const name of [s.title, ...s.aliases]) {
      const k = fold(name);
      if (k.length < 3) continue;
      if (hay.includes(` ${k} `) && (!bestExact || k.length > bestExact.len)) {
        bestExact = { id: s.id, len: k.length };
      }
    }
  }
  if (bestExact) {
    const p = parseTitle(rawText);
    return { seriesId: bestExact.id, volumeNumber: p.number };
  }

  // 2. Başlıkta ufak yazım hatası varsa (ör. "Bersek 1. cilt") yüksek eşikli bulanık eşleştirme.
  if (allowFuzzy) {
    const p = parseTitle(rawText);
    const cleaned = fold(p.series);
    if (cleaned.length >= 4) {
      let bestFuzzy: { id: number; score: number } | null = null;
      for (const s of catalog) {
        for (const name of [s.title, ...s.aliases]) {
          if (fold(name).length < 4) continue;
          const sc = fuzzyScore(cleaned, name);
          if (sc >= 0.8 && (!bestFuzzy || sc > bestFuzzy.score)) bestFuzzy = { id: s.id, score: sc };
        }
      }
      if (bestFuzzy) return { seriesId: bestFuzzy.id, volumeNumber: p.number };
    }
  }
  return null;
}

/**
 * İkinci el ilanı sınıflandırır:
 * 1) Yasaklı ifade ("özel ilan", "bu ilanı satın almayın"...) → reddedilir.
 * 2) Başlıkta bilinen seri adı aranır.
 * 3) Başlıkta yoksa açıklamada aranır.
 * 4) Hiçbirinde yoksa "Listelenmemiş İlanlar" (unlisted: true) kategorisine ayrılır.
 */
export function classifySecondhand(raw: RawSecondhand, catalog: CatalogSeriesRef[]): SecondhandClassification {
  if (!raw.title.trim() || !/^https?:\/\//i.test(raw.url)) return { ok: false, reason: "geçersiz kayıt" };
  if (isExcludedSecondhand(raw.title, raw.description)) return { ok: false, reason: "yasaklı ifade (özel/satın almayın)" };

  const fromTitle = findSeriesInText(raw.title, catalog, true);
  if (fromTitle) {
    return { ok: true, seriesId: fromTitle.seriesId, volumeNumber: fromTitle.volumeNumber, matchSource: "title", unlisted: false };
  }

  if (raw.description && raw.description.trim().length > 0) {
    const fromDesc = findSeriesInText(raw.description, catalog, false);
    if (fromDesc) {
      return { ok: true, seriesId: fromDesc.seriesId, volumeNumber: fromDesc.volumeNumber, matchSource: "description", unlisted: false };
    }
  }

  // Başlıkta ve açıklamada manga/çizgi roman izi varsa "Listelenmemiş İlanlar"a ekle.
  const combined = fold(`${raw.title} ${raw.description ?? ""}`);
  if (!MANGA_HINT.test(combined)) return { ok: false, reason: "manga ilgisi bulunamadı" };
  return { ok: true, seriesId: null, volumeNumber: parseTitle(raw.title).number, matchSource: "unlisted", unlisted: true };
}

export interface SecondhandAdapter {
  platform: SecondhandPlatform;
  origin: string;
  listUrls: string[];
  parsePage(html: string): RawSecondhand[];
}

function parseJsonLdProducts(html: string, platform: SecondhandPlatform, origin: string): RawSecondhand[] {
  const out: RawSecondhand[] = [];
  for (const m of html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(m[1]) as Record<string, unknown>;
      const list = Array.isArray(parsed.itemListElement) ? parsed.itemListElement : [parsed];
      for (const entry of list) {
        const obj = ((entry as Record<string, unknown>).item ?? entry) as Record<string, unknown>;
        const title = clean(String(obj.name ?? ""));
        const rawUrl = String(obj.url ?? "");
        const url = URL.parse(rawUrl, origin);
        if (!title || !url || url.origin !== origin) continue;
        const offers = (obj.offers ?? {}) as Record<string, unknown>;
        const priceNum = Math.round(Number(offers.price) * 100) || null;
        out.push({
          platform,
          externalId: slugify(url.pathname).slice(-48) || url.pathname,
          url: url.href,
          title,
          description: clean(String(obj.description ?? "")),
          price: priceNum,
          imageUrl: typeof obj.image === "string" && /^https:\/\//.test(obj.image) ? obj.image : null,
        });
      }
    } catch { /* geçersiz json-ld */ }
  }
  return out;
}

/**
 * robots.txt ve anti-bot korumalarına (Cloudflare/Akamai) saygılı ikinci el adaptörleri.
 * Site 403/429 veya CAPTCHA döndürürse PoliteClient zorlamadan durur; resmi feed/JSON aktarımıyla beslenebilir.
 */
export const SECONDHAND_ADAPTERS: SecondhandAdapter[] = [
  {
    platform: "sahibinden",
    origin: "https://www.sahibinden.com",
    listUrls: ["https://www.sahibinden.com/kitap-dergi-film-cizgi-roman"],
    parsePage(html) {
      const $ = cheerio.load(html);
      const out: RawSecondhand[] = [];
      $("tr.searchResultsItem[data-id]").each((_, el) => {
        const c = $(el);
        const id = c.attr("data-id");
        const a = c.find("a.classifiedTitle").first();
        const url = URL.parse(a.attr("href") ?? "", "https://www.sahibinden.com");
        const title = clean(a.text());
        if (!id || !url || !title) return;
        out.push({
          platform: "sahibinden", externalId: id, url: url.href, title,
          price: parsePrice(c.find(".searchResultsPriceValue").text()),
          city: clean(c.find(".searchResultsLocationValue").text()),
          imageUrl: c.find("img").attr("src") ?? null,
        });
      });
      return out.length ? out : parseJsonLdProducts(html, "sahibinden", "https://www.sahibinden.com");
    },
  },
  {
    platform: "letgo",
    origin: "https://www.letgo.com",
    listUrls: ["https://www.letgo.com/cizgi-roman-manga_c15595"],
    parsePage: (html) => parseJsonLdProducts(html, "letgo", "https://www.letgo.com"),
  },
  {
    platform: "dolap",
    origin: "https://dolap.com",
    listUrls: ["https://dolap.com/kitap-dergi"],
    parsePage: (html) => parseJsonLdProducts(html, "dolap", "https://dolap.com"),
  },
  {
    platform: "gardrops",
    origin: "https://www.gardrops.com",
    listUrls: ["https://www.gardrops.com/kitap"],
    parsePage: (html) => parseJsonLdProducts(html, "gardrops", "https://www.gardrops.com"),
  },
];

/** Ham ikinci el listesini sınıflandırıp veritabanına işler. */
export async function saveSecondhandBatch(items: RawSecondhand[]): Promise<{ saved: number; excluded: number; unlisted: number }> {
  const db = await getDb();
  const catalog = await rows<CatalogSeriesRef>(sql`SELECT s.id, s.title, s.aliases FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed`);
  const seriesNames = new Map(catalog.map((c) => [c.id, c.title]));
  const now = new Date();
  let saved = 0, excluded = 0, unlisted = 0;

  for (const raw of items) {
    const cls = classifySecondhand(raw, catalog);
    if (!cls.ok) {
      excluded++;
      continue;
    }
    const ext = raw.externalId.slice(0, 120);
    const baseSlug = slugify(`${raw.platform}-${raw.title}`).slice(0, 64) || raw.platform;
    const slug = `${baseSlug}-${slugify(ext).slice(-14) || Math.abs(ext.split("").reduce((a, b) => ((a << 5) - a + b.charCodeAt(0)) | 0, 0))}`;
    const seriesTitle = cls.seriesId ? seriesNames.get(cls.seriesId) ?? "" : "";
    const searchText = fold(`${raw.title} ${raw.description ?? ""} ${seriesTitle} ${raw.city ?? ""} ${SECONDHAND_PLATFORMS[raw.platform]}`);
    const price = raw.price && raw.price > 0 && raw.price < 100_000_000 ? Math.round(raw.price) : null;

    await db.insert(s.secondhandListings).values({
      platform: raw.platform,
      externalId: ext,
      slug,
      url: raw.url,
      title: raw.title.slice(0, 220),
      description: raw.description ? raw.description.slice(0, 1200) : null,
      price,
      city: raw.city ? raw.city.slice(0, 80) : null,
      condition: raw.condition ? raw.condition.slice(0, 60) : null,
      imageUrl: raw.imageUrl && /^https:\/\//.test(raw.imageUrl) ? raw.imageUrl.slice(0, 500) : null,
      seriesId: cls.seriesId,
      volumeNumber: cls.volumeNumber,
      matchSource: cls.matchSource,
      unlisted: cls.unlisted,
      searchText,
      active: true,
      lastSeenAt: now,
    }).onConflictDoUpdate({
      target: [s.secondhandListings.platform, s.secondhandListings.externalId],
      set: {
        url: raw.url,
        title: raw.title.slice(0, 220),
        description: raw.description ? raw.description.slice(0, 1200) : null,
        price,
        city: raw.city ? raw.city.slice(0, 80) : null,
        condition: raw.condition ? raw.condition.slice(0, 60) : null,
        seriesId: cls.seriesId,
        volumeNumber: cls.volumeNumber,
        matchSource: cls.matchSource,
        unlisted: cls.unlisted,
        searchText,
        active: true,
        lastSeenAt: now,
      },
    });
    saved++;
    if (cls.unlisted) unlisted++;
  }
  return { saved, excluded, unlisted };
}

/** Tüm ikinci el adaptörlerini robots.txt ve anti-bot korumalarına uyarak dener. */
export async function crawlSecondhand(): Promise<{ results: { platform: SecondhandPlatform; status: string; count: number }[] }> {
  const results: { platform: SecondhandPlatform; status: string; count: number }[] = [];
  for (const a of SECONDHAND_ADAPTERS) {
    const http = new PoliteClient(a.origin, 6000);
    const collected: RawSecondhand[] = [];
    let status = "ok";
    for (const url of a.listUrls) {
      try {
        const html = await http.get(url);
        if (/bm-verify|cf-turnstile|just a moment|attention required/i.test(html)) {
          status = "anti-bot engeli";
          break;
        }
        collected.push(...a.parsePage(html));
      } catch (e) {
        status = e instanceof BlockedError ? e.message : String(e).slice(0, 120);
        break;
      }
    }
    if (collected.length) {
      const r = await saveSecondhandBatch(collected);
      results.push({ platform: a.platform, status: `${r.saved} kaydedildi (${r.unlisted} listelenmemiş, ${r.excluded} elendi)`, count: r.saved });
    } else {
      results.push({ platform: a.platform, status, count: 0 });
    }
  }
  return { results };
}
