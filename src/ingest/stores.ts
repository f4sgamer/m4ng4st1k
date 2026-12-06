import * as cheerio from "cheerio";
import { clean, cover, detectPreorder, parsePrice, type PageResult, type RawItem, type StoreAdapter } from "./adapters";
import { publisherKey } from "./parse";

/**
 * Ek mağazalar. Hepsi catalogOnly: yalnızca kataloğa kayıtlı serilere bağlanır, yeni seri açmaz;
 * böylece karışık listelerdeki (çizgi roman, roman) ürünler siteye sızmaz.
 */
const CATEGORY = "Çizgi Roman > Manga";
type Draft = Partial<Omit<RawItem, "title" | "price">> & { href?: string; title?: string | null; price?: number | null };

/** Eksik alanlı veya başka siteye giden kaydı eler. */
function item(origin: string, d: Draft): RawItem | null {
  if (!d.externalId || !d.href || !d.title || !d.price) return null;
  const url = URL.parse(d.href, origin);
  if (!url || url.origin !== origin) return null;
  url.hash = "";
  return {
    externalId: d.externalId, url: url.href, title: d.title, price: d.price, author: d.author ?? null, publisher: d.publisher ?? null,
    category: CATEGORY, language: d.language ?? null, listPrice: d.listPrice ?? null, inStock: d.inStock ?? true,
    isPreorder: d.isPreorder ?? detectPreorder(d.title, d.releaseDate ?? null),
    coverUrl: d.coverUrl ?? null, releaseDate: d.releaseDate ?? null, isbn: d.isbn ?? null,
  };
}
/** Adın sonuna eklenen yayınevini atar: "Horimiya 12 Akıl Çelen Kitaplar" */
export function dropPublisher(title: string | null, publisher: string | null): string | null {
  if (!title || !publisher) return title;
  const w = title.split(" ");
  for (let n = Math.min(4, w.length - 1); n > 0; n--)
    if (publisherKey(w.slice(-n).join(" ")) === publisherKey(publisher)) return w.slice(0, -n).join(" ");
  return title;
}
const found = (xs: (RawItem | null)[]) => xs.filter((x): x is RawItem => x !== null);

const ID = "https://www.idefix.com";
type IdefixVariant = { id: number; price: number; handleUrl: string; stock: number; isSalable?: boolean; originalName: string; authorName?: string | null; properties?: { text: string; valueText: string }[] };
export const idefix: StoreAdapter = {
  key: "idefix", catalogOnly: true,
  store: { name: "idefix", slug: "idefix", homepage: `${ID}/` },
  origin: ID,
  pageUrl: (p) => `${ID}/manga-c-330731344${p > 1 ? `?sayfa=${p}` : ""}`,
  parsePage(html): PageResult {
    const m = html.match(/id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
    if (!m) return { items: [], cards: 0, lastPage: 1 };
    const c = JSON.parse(m[1]).props?.pageProps?.categoryData as { recordCount: number; limit: number; items: { brandName: string; variants: IdefixVariant[] }[] };
    const list = c?.items ?? [];
    const items = found(list.map(({ brandName, variants: [v] }) => {
      if (!v) return null;
      // Adın başına yayınevi ekleniyor: "Athica Yayınları Berserk Cilt 1"
      const name = v.originalName.startsWith(`${brandName} `) ? v.originalName.slice(brandName.length) : v.originalName;
      return item(ID, {
        externalId: String(v.id), href: v.handleUrl, title: clean(name.replace(/\[[^\]]*\]/g, " ")), price: Math.round(v.price * 100) || null,
        publisher: clean(brandName), author: clean(v.authorName ?? ""), inStock: v.stock > 0 && v.isSalable !== false,
        isPreorder: detectPreorder(v.originalName, null),
        language: v.properties?.find((p) => p.text === "Basım Dili")?.valueText ?? null,
      });
    }));
    return { items, cards: list.length, lastPage: c?.recordCount ? Math.ceil(c.recordCount / (c.limit || 24)) : 1 };
  },
};

/** T-Soft altyapılı mağazaların ortak ürün listesi */
/**
 * T-Soft altyapılı mağazalar. `publisher` verilirse karttaki marka yok sayılır: yayınevinin kendi
 * dükkânında (ör. Marmara Çizgi) marka alanında Japon yayıncı (Shueisha, Kodansha) yazar.
 */
function tsoft(key: string, name: string, origin: string, path: string, cdn: string, opts: { publisher?: string } = {}): StoreAdapter {
  return {
    key, catalogOnly: true, store: { name, slug: key, homepage: `${origin}/` }, origin,
    pageUrl: (p) => `${origin}${path}${p > 1 ? `?pg=${p}` : ""}`,
    parsePage(html) {
      const $ = cheerio.load(html);
      const cards = $(".product-item");
      const items = found(cards.map((_, el) => {
        const c = $(el);
        const a = c.find("a.product-title").first();
        const oosText = /\b(tukendi|stokta yok|temin edilemiyor)\b/.test(clean(c.find(".out-of-stock, .stock-alarm, .badge-stock, .product-stock").text())?.toLocaleLowerCase("tr-TR") ?? "");
        const cartBtn = c.find(".add-to-cart-btn").first();
        const cartHidden = cartBtn.length === 0 || /display\s*:\s*none|d-none|hidden/i.test(`${cartBtn.attr("style") ?? ""} ${cartBtn.attr("class") ?? ""}`);
        return item(origin, {
          externalId: a.attr("href"), href: a.attr("href"), title: clean(a.text()), price: parsePrice(c.find(".product-price").first().text()),
          listPrice: parsePrice(c.find(".product-price-not-discounted").first().text()), publisher: opts.publisher ?? clean(c.find(".brand-title").first().text()),
          author: clean(c.find(".model-info, .model-title").first().text()), inStock: !oosText && !cartHidden,
          isPreorder: detectPreorder(c.text(), null),
          coverUrl: cover(c.find("img[data-src]").attr("data-src") ?? c.find("img").first().attr("src"), cdn),
        });
      }).get());
      const total = html.match(/Toplam\s*<span[^>]*>\s*([\d.]+)\s*<\/span>\s*ürün/)?.[1];
      // Sayfa boyu mağazaya göre değişir (32 veya 16); sayfalama bağlantıları da hesaba katılır.
      const byTotal = total ? Math.ceil(Number(total.replace(/\./g, "")) / 32) : 1;
      const byLinks = Math.max(1, ...[...html.matchAll(/[?&]pg=(\d+)/g)].map((m) => Number(m[1])));
      return { items, cards: cards.length, lastPage: Math.max(byTotal, byLinks) };
    },
  };
}
export const ravza = tsoft("ravza-kitap", "Ravza Kitap", "https://www.ravzakitap.com", "/manga-anime", "cdn.ravzakitap.com");
export const marmaraCizgi = tsoft("marmara-cizgi", "Marmara Çizgi Dükkan", "https://dukkan.marmaracizgi.com.tr", "/manga-ve-manhwa", "dukkanmarmaracizgi.tsoftstatic.com", { publisher: "Marmara Çizgi" });
export const istanbulKitapcisi = tsoft("istanbul-kitapcisi", "İstanbul Kitapçısı", "https://www.istanbulkitapcisi.com", "/cizgi-roman", "www.istanbulkitapcisi.com");

const GS = "https://www.gerekliseyler.com.tr";
export const gerekliSeyler: StoreAdapter = {
  key: "gerekli-seyler", catalogOnly: true,
  store: { name: "Gerekli Şeyler", slug: "gerekli-seyler", homepage: `${GS}/` },
  origin: GS,
  pageUrl: (p) => `${GS}/marka/gerekli-seyler${p > 1 ? `?tp=${p}` : ""}`,
  parsePage(html) {
    const $ = cheerio.load(html);
    const cards = $(".showcase");
    const items = found(cards.map((_, el) => {
      const c = $(el);
      const a = c.find(".showcase-title a").first();
      return item(GS, {
        externalId: a.attr("href"), href: a.attr("href"), title: clean(a.text()), publisher: clean(c.find(".showcase-brand").text()),
        price: parsePrice(c.find(".showcase-price-new").text()), listPrice: parsePrice(c.find(".showcase-price-old").text()),
        inStock: c.find('[data-selector="add-to-cart"]').length > 0,
        isPreorder: detectPreorder(c.text(), null),
        coverUrl: cover(c.find(".showcase-image img").attr("src")?.replace(/^\/\//, "https://"), "www.gerekliseyler.com.tr"),
      });
    }).get());
    return { items, cards: cards.length, lastPage: Math.max(1, ...[...html.matchAll(/\?tp=(\d+)/g)].map((m) => Number(m[1]))) };
  },
};

const KS = "https://www.kitapsec.com";
export const kitapsec: StoreAdapter = {
  key: "kitapsec", catalogOnly: true,
  store: { name: "Kitapseç", slug: "kitapsec", homepage: `${KS}/` },
  origin: KS,
  pageUrl: (p) => `${KS}/Products/Edebiyat/Cizgi-Roman/${p > 1 ? `${p}-6-0a0-0-0-0-0-0.xhtml` : ""}`,
  parsePage(html) {
    const $ = cheerio.load(html);
    const cards = $(".Ks_UrunSatir");
    const items = found(cards.map((_, el) => {
      const c = $(el);
      // Burada noktalı ondalık kullanılıyor: "181.00"
      const num = (s?: string) => Math.round(parseFloat((s ?? "").replace(/,/g, "")) * 100) || null;
      return item(KS, {
        externalId: c.attr("id"), href: c.find('meta[itemprop="url"]').attr("content"), title: dropPublisher(clean(c.find("a.text").text().replace(/`/g, "'")), clean(c.find(".yynImg a").first().attr("title"))),
        price: num(c.find('meta[itemprop="price"]').attr("content")), listPrice: num(c.find(".piyasa").text()),
        publisher: clean(c.find(".yynImg a").first().attr("title")), isbn: c.find('meta[itemprop="sku"]').attr("content") ?? null,
        inStock: /InStock/.test(c.find('link[itemprop="availability"]').attr("href") ?? ""),
      });
    }).get());
    return { items, cards: cards.length, lastPage: Math.max(1, ...[...html.matchAll(/Cizgi-Roman\/(\d+)-6-/g)].map((m) => Number(m[1]))) };
  },
};

const KA = "https://www.kitapambari.com";
export const kitapAmbari: StoreAdapter = {
  key: "kitap-ambari", catalogOnly: true,
  store: { name: "Kitap Ambarı", slug: "kitap-ambari", homepage: `${KA}/` },
  origin: KA,
  lists: ["manga", "athica", "gerekli şeyler", "komikşeyler", "akılçelen", "marmara çizgi", "kurukafa", "kayıp kıta"],
  pageUrl: (p, list = "manga") => `${KA}/arama?q=${encodeURIComponent(list)}${p > 1 ? `&page=${p}` : ""}`,
  parsePage(html) {
    const $ = cheerio.load(html);
    const cards = $(".Product-content");
    const items = found(cards.map((_, el) => {
      const c = $(el);
      const a = c.find(".name a").first();
      const num = (s?: string) => Math.round(Number(s) * 100) || null;
      return item(KA, {
        externalId: a.attr("href")?.replace(KA, ""), href: a.attr("href"), title: clean(a.text()), author: clean(c.find(".writer").text()),
        publisher: clean(c.find(".publisher").text()), price: num(c.find(".price_sale").attr("data-price")),
        listPrice: num(c.find(".price_list").attr("data-price")), inStock: c.parent().find(".button_add_to_cart").length > 0,
      });
    }).get());
    const total = html.match(/(\d+)\s*Kayıt bulundu/)?.[1];
    return { items, cards: cards.length, lastPage: total ? Math.ceil(Number(total) / 20) : 1 };
  },
};

const DD = "https://destekdukkan.com";
/** Athica'nın bağlı olduğu Destek Medya Grubu'nun kendi mağazası (yayınevi fiyatı, ön sipariş). */
export const destekDukkan: StoreAdapter = {
  // Athica Books listesi roman, Wattpad ve K-pop kitaplarını da içerir.
  key: "destek-dukkan", catalogOnly: true, mixedCatalog: true,
  store: { name: "Athica (Destek Dükkan)", slug: "destek-dukkan", homepage: `${DD}/athica` },
  origin: DD,
  pageUrl: (p) => `${DD}/athica${p > 1 ? `?p=${p}` : ""}`,
  parsePage(html) {
    const $ = cheerio.load(html);
    const cards = $(".kitap-liste .book");
    const items = found(cards.map((_, el) => {
      const c = $(el);
      const a = c.find("a.title").first();
      const img = c.find("img").first().attr("data-src");
      return item(DD, {
        externalId: a.attr("href"), href: a.attr("href"), title: clean(a.text()),
        author: clean(c.find(".yazarlar .author").first().text()),
        // Sitede "Athica Books" yazıyor; katalogdaki yayınevi anahtarı "Athica".
        publisher: "Athica",
        price: parsePrice(c.find(".fiyat").attr("data-price") ?? ""),
        listPrice: parsePrice(c.find(".indirim").attr("data-price") ?? ""),
        inStock: c.find(".h-sepete-ekle, form.addToCart").length > 0,
        isPreorder: c.find(".onsiparis-arrow-container, .onsiparis-container").length > 0,
        coverUrl: cover(img, "static.destekdukkan.com"),
        // Kapak dosya adı ISBN'dir: .../9786258858549-front-cover.jpg
        isbn: img?.match(/\/(97[89]\d{10})-/)?.[1] ?? null,
      });
    }).get());
    return { items, cards: cards.length, lastPage: Math.max(1, ...[...html.matchAll(/[?&]p=(\d+)/g)].map((m) => Number(m[1]))) };
  },
};

/** Ürünleriyle yeni seri açılmayacak (karışık katalog) mağaza anahtarları. */
export const MIXED_CATALOG_KEYS: ReadonlySet<string> = new Set(["destek-dukkan"]);

/** Yalnızca canlı taramada ve ürün bağlantılarında doğrulanmış çalışan mağazalar. */
export const EXTRA: StoreAdapter[] = [idefix, gerekliSeyler, destekDukkan, marmaraCizgi, ravza, kitapsec, istanbulKitapcisi, kitapAmbari];
