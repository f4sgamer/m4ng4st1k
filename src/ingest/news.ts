import * as cheerio from "cheerio";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import * as s from "@/db/schema";
import { fold, slugify } from "@/lib/text";
import { USER_AGENT } from "./http";

type FeedDef = {
  source: string;
  url: string;
  language: "tr" | "en";
  /** true: tüm öğeler zaten manga/anime odaklı, false: başlık/özet/etiket manga filtresinden geçer */
  mangaDedicated: boolean;
};

export const NEWS_FEEDS: FeedDef[] = [
  { source: "Kayıp Rıhtım", url: "https://kayiprihtim.com/feed/", language: "tr", mangaDedicated: false },
  { source: "FRPNET", url: "https://frpnet.net/feed", language: "tr", mangaDedicated: false },
  { source: "IGN Türkiye", url: "https://tr.ign.com/feed.xml", language: "tr", mangaDedicated: false },
  { source: "Anime News Network", url: "https://www.animenewsnetwork.com/news/rss.xml?ann-edition=us", language: "en", mangaDedicated: true },
  { source: "AniTrendz", url: "https://anitrendz.net/news/feed/", language: "en", mangaDedicated: true },
];

const MANGA_NEWS_RE = /\b(manga|anime|shonen|seinen|shoujo|mangaka|cizgi roman|one piece|berserk|jujutsu|chainsaw man|naruto|bleach|demon slayer|vinland saga|attack on titan|hunter x hunter|sakamoto|dandadan|blue lock|dragon ball|gerekli seyler|athica|marmara cizgi|komikseyler|akil celen|crunchyroll|shueisha|kodansha|jump)\b/;

export type ParsedNews = {
  title: string;
  summary: string | null;
  url: string;
  source: string;
  language: "tr" | "en";
  imageUrl: string | null;
  publishedAt: Date;
  categories: string[];
};

const stripHtml = (s: string) =>
  cheerio.load(`<div>${s}</div>`)("div").text().replace(/\s+/g, " ").trim();

export function parseRssXml(xml: string, feed: FeedDef): ParsedNews[] {
  const $ = cheerio.load(xml, { xmlMode: true });
  const out: ParsedNews[] = [];
  $("item, entry").each((_, el) => {
    const c = $(el);
    const title = c.find("title").first().text().replace(/\s+/g, " ").trim();
    const link = (c.find("link").first().attr("href") || c.find("link").first().text() || "").trim();
    if (!title || !/^https?:\/\//i.test(link)) return;
    const rawDesc = c.find("description, summary").first().text() || c.find("content\\:encoded, content").first().text() || "";
    const summary = stripHtml(rawDesc).slice(0, 320) || null;
    const categories = c.find("category").map((_, cat) => $(cat).text().trim()).get().filter(Boolean);
    const imgFromMedia = c.find("media\\:content, media\\:thumbnail, enclosure").first().attr("url");
    const imgFromHtml = rawDesc.match(/<img[^>]+src=["'](https:\/\/[^"']+)["']/i)?.[1];
    const imageUrl = (imgFromMedia && /^https:\/\//.test(imgFromMedia) ? imgFromMedia : imgFromHtml) ?? null;
    const dateRaw = c.find("pubDate, published, updated").first().text().trim();
    const parsedDate = dateRaw ? new Date(dateRaw) : new Date();
    const publishedAt = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    const hay = fold(`${title} ${summary ?? ""} ${categories.join(" ")}`);
    const relevant = feed.mangaDedicated
      ? (feed.source === "Anime News Network" ? /\b(manga|volume|comic|shonen|seinen|jump|magazine|author|creator|ends|hiatus|resumes|adaptation|licensed|print)\b/.test(hay) : true)
      : MANGA_NEWS_RE.test(hay);
    if (!relevant) return;

    out.push({ title: title.slice(0, 220), summary, url: link.slice(0, 500), source: feed.source, language: feed.language, imageUrl, publishedAt, categories });
  });
  return out;
}

/** RSS beslemelerini otomatik çekip katalogdaki serilerle eşleştirerek kaydeder. */
export async function ingestNews(): Promise<{ added: number; checked: number }> {
  const db = await getDb();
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
      const res = await fetch(feed.url, { headers: { "User-Agent": USER_AGENT, Accept: "application/rss+xml, application/xml, text/xml" }, signal: AbortSignal.timeout(15_000) });
      if (!res.ok) continue;
      const items = parseRssXml(await res.text(), feed).slice(0, 20);
      checked += items.length;
      for (const item of items) {
        const hash = createHash("sha1").update(item.url).digest("hex").slice(0, 7);
        const slug = `${slugify(item.title).slice(0, 65) || "haber"}-${hash}`;
        const seriesId = matchSeries(`${item.title} ${item.summary ?? ""}`);
        const inserted = await db.insert(s.newsItems).values({
          slug,
          title: item.title,
          summary: item.summary,
          url: item.url,
          source: item.source,
          language: item.language,
          imageUrl: item.imageUrl,
          seriesId,
          publishedAt: item.publishedAt,
        }).onConflictDoNothing().returning({ id: s.newsItems.id });
        if (inserted.length) added++;
      }
    } catch (e) {
      console.error(`Haber kaynağı alınamadı (${feed.source}):`, e instanceof Error ? e.message : e);
    }
  }
  return { added, checked };
}
