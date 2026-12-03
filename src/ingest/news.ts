import * as cheerio from "cheerio";
import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import * as s from "@/db/schema";
import { fold, slugify } from "@/lib/text";
import { USER_AGENT } from "./http";

type FeedDef = {
  source: string;
  url: string;
  language: "tr";
  /** true: tüm öğeler zaten manga/anime odaklı, false: başlık/özet/etiket manga filtresinden geçer */
  mangaDedicated: boolean;
};

/** Yalnızca doğrulanmış aktif Türkçe manga/geek haber kaynakları. */
export const NEWS_FEEDS: FeedDef[] = [
  { source: "Kayıp Rıhtım", url: "https://kayiprihtim.com/feed/", language: "tr", mangaDedicated: false },
  { source: "FRPNET", url: "https://frpnet.net/feed", language: "tr", mangaDedicated: false },
  { source: "IGN Türkiye", url: "https://tr.ign.com/feed.xml", language: "tr", mangaDedicated: false },
  { source: "Geekyapar!", url: "https://geekyapar.com/feed/", language: "tr", mangaDedicated: false },
  { source: "Fantastik Canavarlar", url: "https://fantastikcanavarlar.com/feed/", language: "tr", mangaDedicated: false },
];

const MANGA_NEWS_RE =
  /\b(manga|anime|shonen|seinen|shoujo|mangaka|cizgi roman|one piece|berserk|jujutsu|chainsaw man|naruto|bleach|demon slayer|iblis keser|vinland saga|attack on titan|titana saldiri|hunter x hunter|sakamoto|dandadan|blue lock|dragon ball|frieren|solo leveling|spy x family|gerekli seyler|athica|marmara cizgi|komikseyler|akil celen|kurukafa|kayip kita|crunchyroll|shueisha|kodansha|jump|webtoon|manhwa|studio ghibli|miyazaki)\b/;

export type ParsedNews = {
  title: string;
  summary: string | null;
  highlight: string | null;
  url: string;
  source: string;
  language: "tr";
  imageUrl: string | null;
  publishedAt: Date;
  categories: string[];
};

const stripHtml = (raw: string) =>
  cheerio
    .load(`<div>${raw}</div>`)("div")
    .text()
    .replace(/\s+/g, " ")
    .replace(/\b(Devamını oku|Read more|The post .*? appeared first on .*?)\.?$/gi, "")
    .trim();

/** Metni cümle sınırını bozmadan belirtilen uzunluğa kısaltır. */
export function cleanExcerpt(text: string, maxLen = 1050): string | null {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return null;
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen);
  const lastEnd = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "));
  if (lastEnd > maxLen * 0.55) return slice.slice(0, lastEnd + 1).trim();
  return `${slice.trim()}…`;
}

const HOOK_RE =
  /(\d{4}|\d+\s*(?:cilt|bölüm|sezon|milyon|yıl|ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık)|duyurdu|açıklandı|yayınlanacak|çıkış tarihi|final|uyarlama|resmi|ilk kez|rekor|başlıyor|dönüyor|türkçe)/i;

/** Haberin en can alıcı, somut bilgi içeren 1-2 cümlesini seçer. */
export function pickHighlight(text: string, title: string): string | null {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length < 70) return null;
  const sentences = clean
    .split(/(?<=[.!?])\s+/)
    .map((x) => x.trim())
    .filter((x) => x.length >= 45 && x.length <= 360 && fold(x) !== fold(title));
  if (!sentences.length) return null;

  let best = sentences[0];
  let bestScore = -1;
  for (let i = 0; i < Math.min(sentences.length, 10); i++) {
    const s = sentences[i];
    let score = 0;
    if (HOOK_RE.test(s)) score += 3;
    if (/[“"«»]/.test(s)) score += 2;
    if (s.length >= 85 && s.length <= 240) score += 2;
    if (i > 0 && i <= 4) score += 1; // İlk cümle yerine gövdedeki asıl detayı tercih et
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best;
}

export function parseRssXml(xml: string, feed: FeedDef): ParsedNews[] {
  const $ = cheerio.load(xml, { xmlMode: true });
  const out: ParsedNews[] = [];
  $("item, entry").each((_, el) => {
    const c = $(el);
    const title = c.find("title").first().text().replace(/\s+/g, " ").trim();
    const link = (c.find("link").first().attr("href") || c.find("link").first().text() || "").trim();
    if (!title || !/^https?:\/\//i.test(link)) return;

    const rawEncoded = c.find("content\\:encoded, content").first().text() || "";
    const rawDesc = c.find("description, summary").first().text() || "";
    const fullText = stripHtml(rawEncoded.length > rawDesc.length ? rawEncoded : rawDesc);
    const summary = cleanExcerpt(fullText, 1050);
    const highlight = pickHighlight(fullText, title);

    const categories = c.find("category").map((_, cat) => $(cat).text().trim()).get().filter(Boolean);
    const imgFromMedia = c.find("media\\:content, media\\:thumbnail, enclosure").first().attr("url");
    const imgFromHtml = (rawEncoded || rawDesc).match(/<img[^>]+src=["'](https:\/\/[^"']+)["']/i)?.[1];
    const imageUrl = (imgFromMedia && /^https:\/\//.test(imgFromMedia) ? imgFromMedia : imgFromHtml) ?? null;
    const dateRaw = c.find("pubDate, published, updated").first().text().trim();
    const parsedDate = dateRaw ? new Date(dateRaw) : new Date();
    const publishedAt = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    const hay = fold(`${title} ${summary ?? ""} ${categories.join(" ")}`);
    const relevant = feed.mangaDedicated || MANGA_NEWS_RE.test(hay);
    if (!relevant) return;

    out.push({
      title: title.slice(0, 220),
      summary,
      highlight,
      url: link.slice(0, 500),
      source: feed.source,
      language: "tr",
      imageUrl,
      publishedAt,
      categories,
    });
  });
  return out;
}

/** Türkçe RSS beslemelerini otomatik çekip katalogdaki serilerle eşleştirerek kaydeder. */
export async function ingestNews(): Promise<{ added: number; checked: number }> {
  const db = await getDb();
  // İngilizce haber kalıntılarını temizle
  await db.delete(s.newsItems).where(eq(s.newsItems.language, "en"));

  const catalog = await rows<{ id: number; title: string; aliases: string[] }>(sql`
    SELECT s.id, s.title, s.aliases FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed`);

  const matchSeries = (text: string): number | null => {
    const hay = ` ${fold(text)} `;
    let best: { id: number; len: number } | null = null;
    for (const c of catalog) {
      for (const n of [c.title, ...c.aliases]) {
        const k = fold(n);
        if (k.length < 4) continue;
        if (hay.includes(` ${k} `) && (!best || k.length > best.len)) best = { id: c.id, len: k.length };
      }
    }
    return best?.id ?? null;
  };

  let added = 0, checked = 0;
  for (const feed of NEWS_FEEDS) {
    try {
      const res = await fetch(feed.url, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/rss+xml, application/xml, text/xml" },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) continue;
      const items = parseRssXml(await res.text(), feed).slice(0, 25);
      checked += items.length;
      for (const item of items) {
        const hash = createHash("sha1").update(item.url).digest("hex").slice(0, 7);
        const slug = `${slugify(item.title).slice(0, 65) || "haber"}-${hash}`;
        const seriesId = matchSeries(`${item.title} ${item.summary ?? ""}`);
        const inserted = await db
          .insert(s.newsItems)
          .values({
            slug,
            title: item.title,
            summary: item.summary,
            highlight: item.highlight,
            url: item.url,
            source: item.source,
            language: "tr",
            imageUrl: item.imageUrl,
            seriesId,
            publishedAt: item.publishedAt,
          })
          .onConflictDoUpdate({
            target: s.newsItems.url,
            set: {
              summary: sql`CASE WHEN coalesce(length(${s.newsItems.summary}), 0) < coalesce(length(${item.summary}), 0) THEN ${item.summary} ELSE ${s.newsItems.summary} END`,
              highlight: sql`coalesce(${s.newsItems.highlight}, ${item.highlight})`,
              imageUrl: sql`coalesce(${s.newsItems.imageUrl}, ${item.imageUrl})`,
            },
          })
          .returning({ id: s.newsItems.id });
        if (inserted.length) added++;
      }
    } catch (e) {
      console.error(`Haber kaynağı alınamadı (${feed.source}):`, e instanceof Error ? e.message : e);
    }
  }
  return { added, checked };
}
