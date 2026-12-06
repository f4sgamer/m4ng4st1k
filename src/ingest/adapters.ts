import * as cheerio from "cheerio";
import { fold } from "@/lib/text";

export type RawItem = {
  externalId: string; url: string; title: string; author: string | null; publisher: string | null;
  category: string; language: string | null; price: number; listPrice: number | null; inStock: boolean;
  isPreorder?: boolean;
  coverUrl: string | null; releaseDate: string | null; isbn: string | null;
};

/** Metin veya gelecekteki yayın tarihinden ön sipariş durumunu tespit eder. */
export function detectPreorder(text: string, releaseDate?: string | null): boolean {
  if (/\b(on siparis|yakinda cikacak|yakinda stokta|cikacak kitap)\b/.test(fold(text))) return true;
  if (releaseDate && /^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) {
    const today = new Date().toISOString().slice(0, 10);
    if (releaseDate > today) return true;
  }
  return false;
}
/** cards: sayfadaki tüm ürün kartları (fiyatsız/tükenmişler dahil) */
export type PageResult = { items: RawItem[]; cards: number; lastPage: number };

/** Yeni mağaza eklemek için bu arayüzü uygulayıp registry.ts içindeki ADAPTERS listesine ekleyin. */
export interface StoreAdapter {
  key: string;
  store: { name: string; slug: string; homepage: string };
  origin: string;
  /** Ayrı ayrı sayfalanan birden çok liste varsa adları */
  lists?: string[];
  /** Yalnızca katalogdaki serilere bağlanır, yeni seri açmaz. */
  catalogOnly?: boolean;
  /**
   * Liste manga dışı kitapları da içeriyor (ör. yayınevinin roman + manga karışık dükkânı).
   * Yapay zekâ eşleştirici bu mağazanın ürünleriyle yeni seri açmaz; yalnızca mevcut serilere bağlar.
   */
  mixedCatalog?: boolean;
  /** Bayi mağazası: yeni seri açabilir ama yalnızca onaylı yayınevlerinin ürünleri alınır. */
  allowedPublishersOnly?: boolean;
  /** Toplam sayfa sayısı bilinmiyor: boş sayfa gelene kadar sırayla ilerlenir (ör. JSON API'ler). */
  pagedUntilEmpty?: boolean;
  pageUrl(page: number, list?: string): string;
  parsePage(html: string): PageResult;
}

/** "1.234,50 TL" → 123450 */
export function parsePrice(s: string): number | null {
  const m = s.match(/\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?/);
  if (!m) return null;
  const n = Math.round(Number(m[0].replace(/\./g, "").replace(",", ".")) * 100);
  return n > 0 ? n : null;
}
export const clean = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim() || null;

/** Kapaklar yalnızca bilinen görsel sunucularından kabul edilir. */
export function cover(url: string | undefined, host: string): string | null {
  try {
    const u = new URL(url ?? "");
    return u.protocol === "https:" && u.hostname === host ? u.href : null;
  } catch { return null; }
}

const KY = "https://www.kitapyurdu.com";
export const kitapyurdu: StoreAdapter = {
  key: "kitapyurdu",
  store: { name: "Kitapyurdu", slug: "kitapyurdu", homepage: `${KY}/` },
  origin: KY,
  pageUrl: (p) => `${KY}/kategori/kitap-edebiyat-cizgi-roman-manga-anime/1697.html${p > 1 ? `?page=${p}` : ""}`,
  parsePage(html) {
    const $ = cheerio.load(html);
    const items: RawItem[] = [];
    $(".ky-product[data-product-id]").each((_, el) => {
      const c = $(el);
      const id = c.attr("data-product-id");
      const href = c.find("a.ky-product-title").first().attr("href");
      const title = clean(c.find("a.ky-product-title").first().text());
      const price = parsePrice(c.find(".ky-product-sell-price").first().text());
      if (!id || !href || !title || !price) return;
      const url = new URL(href, KY);
      if (url.origin !== KY) return;
      url.search = "";
      const attrs = c.find(".ky-product-details__attribute").map((_, a) => clean($(a).text()) ?? "").get();
      const pick = (label: string) => attrs.find((a) => a.startsWith(label))?.split(":").slice(1).join(":").trim();
      const d = pick("Yayın Tarihi")?.match(/(\d{2})\.(\d{2})\.(\d{4})/);
      const releaseDate = d ? `${d[3]}-${d[2]}-${d[1]}` : null;
      const isPreorder = detectPreorder(c.text(), releaseDate);
      items.push({
        externalId: id, url: url.href, title, price,
        author: clean(c.find(".ky-product-author").first().text()),
        publisher: clean(c.find(".ky-product-publisher").first().text()),
        category: "Edebiyat > Çizgi Roman > Manga-Anime",
        language: attrs.find((a) => /^(TÜRKÇE|İNGİLİZCE|ALMANCA|FRANSIZCA|JAPONCA|İSPANYOLCA|RUSÇA|İTALYANCA|ARAPÇA)/.test(a)) ?? null,
        listPrice: parsePrice(pick("Liste Fiyatı") ?? ""),
        inStock: c.find('[data-action="add-to-cart"]').length > 0,
        isPreorder,
        coverUrl: cover(c.find(".ky-product-cover img").attr("src")?.replace("/wi:200/", "/wi:800/"), "img.kitapyurdu.com"),
        releaseDate,
        isbn: null,
      });
    });
    const total = html.match(/Toplam\s+\d+\s*\/\s*([\d.]+)\s+ürün/)?.[1];
    return { items, cards: $(".ky-product[data-product-id]").length, lastPage: total ? Math.ceil(Number(total.replace(/\./g, "")) / 20) : 1 };
  },
};

const DR = "https://www.dr.com.tr";
export const dr: StoreAdapter = {
  key: "dr",
  store: { name: "D&R", slug: "dr", homepage: `${DR}/` },
  origin: DR,
  // Page dışındaki sıralama parametreleri D&R robots.txt'sinde yasak.
  pageUrl: (p) => `${DR}/kategori/manga${p > 1 ? `?Page=${p}` : ""}`,
  parsePage(html) {
    const $ = cheerio.load(html);
    const items: RawItem[] = [];
    $(".js-prd-item[data-gtm]").each((_, el) => {
      const c = $(el);
      let g: Record<string, unknown>;
      try { g = JSON.parse(c.attr("data-gtm") ?? ""); } catch { return; }
      const id = c.attr("data-id");
      const path = c.attr("data-category");
      const title = clean(String(g.item_name ?? ""));
      if (!id || !path?.startsWith("/kitap/") || !title) return;
      const label = Math.round(Number(g.price) * 100) || null;
      const campaign = parsePrice(c.find(".campaign-price > span").not(".campaign-price-old").first().text());
      const price = campaign ?? label;
      if (!price) return;
      const old = parsePrice(c.find(".campaign-price-old, .prd-price-old, .old-price").first().text());
      const img = c.find(".product-img img").attr("data-src") ?? c.find(".js-prd-img-first").attr("data-image-url");
      items.push({
        externalId: id, url: DR + path, title, price,
        author: clean(String(g.author ?? "")), publisher: clean(String(g.publisher ?? "")),
        category: `${g.item_category ?? ""} > ${g.item_category2 ?? ""}`,
        language: clean(c.attr("data-prd-lang")),
        listPrice: old ?? (campaign ? label : null),
        inStock: g.item_stock === "Yes",
        isPreorder: detectPreorder(c.text(), null),
        coverUrl: cover(img?.replace("/cache/180x245-0/", "/cache/600x600-0/"), "i.dr.com.tr"),
        releaseDate: null, isbn: null,
      });
    });
    const pages = [...html.matchAll(/\/kategori\/manga\?Page=(\d+)/g)].map((m) => Number(m[1]));
    return { items, cards: $(".js-prd-item").length, lastPage: Math.max(1, ...pages) };
  },
};
