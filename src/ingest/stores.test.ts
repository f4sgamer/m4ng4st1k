import { describe, expect, it } from "vitest";
import { Matcher } from "./match";
import { parseTitle } from "./parse";
import { destekDukkan, dropPublisher, marmaraCizgi, EXTRA, gerekliSeyler, idefix, kitapAmbari, kitapsec, komikSeyler, ravza } from "./stores";
import { drCoverForIsbn, kitapsecPageCover, kitapsecProductForIsbn } from "./covers";

describe("ek mağazalar", () => {
  it("Marmara Çizgi dükkânında yayınevini sabitler, src kapağını ve 16'lık sayfalamayı okur", () => {
    const card = `<div class="product-item"><a href="/frieren-cilt-7" class="image-wrapper"><img src="https://dukkanmarmaracizgi.tsoftstatic.com/frieren-cilt-7-O.jpg"></a><a class="add-to-cart-btn" href="#"></a><a href="/frieren-cilt-7" class="product-title">Frieren Cilt 7</a><span class="product-price">147,40</span><span class="product-price-not-discounted">220,00</span></div>`;
    const r = marmaraCizgi.parsePage(`${card}Toplam <span>163</span> ürün<a href="?pg=2">2</a><a href="?pg=11">11</a>`);
    expect(r.lastPage).toBe(11);
    expect(r.items[0]).toMatchObject({
      title: "Frieren Cilt 7", publisher: "Marmara Çizgi", price: 14740, listPrice: 22000, inStock: true,
      url: "https://dukkan.marmaracizgi.com.tr/frieren-cilt-7", coverUrl: "https://dukkanmarmaracizgi.tsoftstatic.com/frieren-cilt-7-O.jpg",
    });
  });
  it("Destek Dükkan (Athica) kartlarını, ön siparişi ve kapaktaki ISBN'i okur", () => {
    const card = (slug: string, title: string, isbn: string, extra = "") => `<div class="book "><a href="/magaza/urun/${slug}" class="kitap"><img data-src="https://static.destekdukkan.com/files/urun_urunler/img/bf/500x725x2/${isbn}-front-cover.jpg" />${extra}</a><div class="yazarlar"><a class="author">Kentaro Miura</a></div><a class="publisher">Athica Books</a><a href="/magaza/urun/${slug}" class="title"><h3>${title}</h3></a><div class="fiyat-container"><span class="fiyat" data-price="182,00 TL"></span><span class="indirim" data-price="280,00 TL"></span></div><form action="/magaza/sepet/" class="addToCart"><button class="h-sepete-ekle">Sepete Ekle</button></form></div>`;
    const html = `<div class="kitap-liste">${card("berserk-21", "Berserk 21", "9786258858549", '<div class="onsiparis-arrow-container"></div>')}${card("x", "", "9786258858471")}</div><a href="?p=2">2</a><a href="?p=13">13</a>`;
    const r = destekDukkan.parsePage(html);
    expect(r).toMatchObject({ cards: 2, lastPage: 13 });
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({
      title: "Berserk 21", author: "Kentaro Miura", publisher: "Athica", price: 18200, listPrice: 28000,
      inStock: true, isPreorder: true, isbn: "9786258858549", url: "https://destekdukkan.com/magaza/urun/berserk-21",
    });
  });
  it("idefix yayınevi önekini atar", () => {
    const data = { props: { pageProps: { categoryData: { recordCount: 995, limit: 24, items: [{ brandName: "Athica Yayınları", variants: [{ id: 3, price: 176.12, handleUrl: "/berserk-p-3", stock: 5, originalName: "Athica Yayınları Berserk Cilt 1" }] }, { brandName: "X", variants: [{ id: 4, price: 10, handleUrl: "https://kotu.example/a", stock: 1, originalName: "Y" }] }] } } } };
    const r = idefix.parsePage(`<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script>`);
    expect(r).toMatchObject({ cards: 2, lastPage: 42 });
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ title: "Berserk Cilt 1", price: 17612, inStock: true, publisher: "Athica Yayınları" });
  });
  it("Ravza (T-Soft) stok ve tükenen ürün ayrımı", () => {
    const r = ravza.parsePage(`Toplam <span class="b">726</span> ürün bulunmaktadır.
      <div class="product-item"><a class="product-title" href="/mashle-8">Mashle 8</a><a class="brand-title">Akılçelen Kitaplar</a>
      <span class="product-price-not-discounted">230,00</span><span class="product-price">188,60</span><span class="add-to-cart-btn"></span></div>
      <div class="product-item"><a class="product-title" href="/mashle-9">Mashle 9</a><a class="brand-title">Akılçelen Kitaplar</a>
      <span class="product-price">188,60</span><span class="add-to-cart-btn d-none"></span><span class="out-of-stock">Tükendi</span></div>`);
    expect(r.lastPage).toBe(23);
    expect(r.items[0]).toMatchObject({ price: 18860, listPrice: 23000, inStock: true, url: "https://www.ravzakitap.com/mashle-8" });
    expect(r.items[1]).toMatchObject({ price: 18860, inStock: false, url: "https://www.ravzakitap.com/mashle-9" });
  });
  it("Gerekli Şeyler: sepet düğmesi yoksa stokta değil", () => {
    const r = gerekliSeyler.parsePage(`<div class="showcase"><div class="showcase-brand">Gerekli Şeyler</div><div class="showcase-title"><a href="/urun/a">Naruto 1.Cilt</a></div><div class="showcase-price-new">180,00 TL</div></div><a href="?tp=22">`);
    expect(r.lastPage).toBe(22);
    expect(r.items[0]).toMatchObject({ price: 18000, inStock: false });
  });
  it("Kitapseç noktalı fiyat ve barkod", () => {
    const r = kitapsec.parsePage(`<div class="Ks_UrunSatir" id="5"><meta itemprop="url" content="https://www.kitapsec.com/Products/n.html"><meta itemprop="sku" content="9786055686390"><meta itemprop="price" content="1181.00"><link itemprop="availability" href="https://schema.org/InStock"><a class="text">Naruto 1. Cilt</a><span class="yynImg"><a title="Gerekli Şeyler Yayıncılık"></a></span><font class="piyasa">1,240.00 TL</font></div>`);
    expect(r.items[0]).toMatchObject({ price: 118100, listPrice: 124000, isbn: "9786055686390", inStock: true });
  });
  it("Kitap Ambarı", () => {
    const r = kitapAmbari.parsePage(`543 Kayıt bulundu<div><a class="button_add_to_cart"></a><div class="Product-content"><div class="name"><a href="https://www.kitapambari.com/inugami-2">İnugami 2</a></div><div class="publisher">Tokyo Manga</div><span class="price price_list" data-price="240.00"></span><span class="price price_sale" data-price="156.00"></span></div></div>`);
    expect(r.lastPage).toBe(28);
    expect(r.items[0]).toMatchObject({ price: 15600, listPrice: 24000, inStock: true, externalId: "/inugami-2" });
  });
  it("sondaki yayınevini atar", () => {
    expect(dropPublisher("Horimiya 12 Akıl Çelen Kitaplar", "Akılçelen Kitaplar")).toBe("Horimiya 12");
    expect(dropPublisher("Eriyen Sınıf", "Kayıp Kıta")).toBe("Eriyen Sınıf");
  });
  it("ek mağaza yeni seri açamaz", () =>
    expect(new Matcher().decide({ storeId: 1, title: "Batman 1", author: null, publisherId: 1, isbn: null, catalogOnly: true })).toMatchObject({ kind: "pending" }));
  it("kırık 404 mağazalar listede yer almaz", () => {
    const keys = EXTRA.map((x) => x.key);
    expect(keys).not.toContain("bkm-kitap");
    expect(keys).not.toContain("pandora");
  });
  it("iki cilt bir arada & ile", () => expect(parseTitle("Dragon Ball 3&4.Cilt")).toMatchObject({ series: "Dragon Ball", number: 3, label: "3-4" }));
});

describe("Komik Şeyler (WooCommerce mağaza API'si)", () => {
  const p = (o: Record<string, unknown>) => ({
    id: 7, name: "JoJo Part 1 + Part 2 Bunkobon Kutulu Set", permalink: "https://komikseyler.com.tr/urun/jojo-part-1-part-2-bunkobon-kutulu-set/",
    prices: { price: "315000", regular_price: "350000", currency_minor_unit: 2 }, is_purchasable: true, is_in_stock: true,
    add_to_cart: { text: "Ön Sipariş Ver" }, images: [{ src: "https://komikseyler.com.tr/wp-content/uploads/jojo.jpg" }],
    categories: [{ name: "Kutu Setler" }], brands: [{ name: "Komik Şeyler Yayınları" }], attributes: [{ name: "Yazar", terms: [{ name: "Hirohiko Araki" }] }], ...o,
  });
  it("ürünü, fiyatı ve ön siparişi okur", () => {
    const r = komikSeyler.parsePage(JSON.stringify([p({}), p({ id: 8, name: "Saga 1", categories: [{ name: "Çizgi Roman" }], add_to_cart: { text: "Sepete Ekle" } })]));
    expect(r.cards).toBe(2);
    expect(r.lastPage).toBe(1);
    expect(r.items[0]).toMatchObject({
      externalId: "7", price: 315000, listPrice: 350000, isPreorder: true, inStock: true, publisher: "Komik Şeyler Yayınları", author: "Hirohiko Araki", language: null,
      coverUrl: "https://komikseyler.com.tr/wp-content/uploads/jojo.jpg", category: "Kutu Setler > Manga",
    });
    expect(r.items[1]).toMatchObject({ isPreorder: false, category: "Çizgi Roman" });
  });
  it("yayınevini ürünün kendisinden alır, yoksa boş bırakır; ithal baskıyı ayırır", () => {
    const r = komikSeyler.parsePage(JSON.stringify([
      p({ id: 1, name: "Nana Cilt 3", brands: [], attributes: [{ name: "Yayınevi", terms: [{ name: "Gerekli Şeyler" }] }] }),
      p({ id: 2, name: "Vinland Saga Vol. 3", brands: [{ name: "Kodansha" }] }),
      p({ id: 3, name: "Bir Manga 1", brands: undefined, attributes: [], add_to_cart: { text: "Sepete Ekle" } }),
      p({ id: 4, name: "Berserk Cilt 2", attributes: [{ name: "Dil", terms: [{ name: "İngilizce" }] }] }),
    ]));
    expect(r.items.map((i) => [i.publisher, i.language])).toEqual([["Gerekli Şeyler", null], ["Kodansha", "İngilizce"], [null, null], ["Komik Şeyler Yayınları", "İngilizce"]]);
  });
  it("yayınevi alanı yoksa kategoriden veya mağazanın kendi ön siparişinden Komikşeyler sayılır", () => {
    const r = komikSeyler.parsePage(JSON.stringify([
      p({ id: 1, brands: [], attributes: [] }),
      p({ id: 2, name: "Berserk 3", brands: [], attributes: [], add_to_cart: { text: "Sepete Ekle" }, categories: [{ name: "Komikşeyler Yayınları" }, { name: "Manga" }] }),
      p({ id: 3, name: "Chainsaw Man Vol. 4", brands: [], attributes: [] }),
    ]));
    expect(r.items.map((i) => [i.publisher, i.language])).toEqual([["Komikşeyler", null], ["Komikşeyler", null], [null, "İngilizce"]]);
  });
  it("tam dolu sayfadan sonra devam eder, JSON değilse hata verir", () => {
    expect(komikSeyler.parsePage(JSON.stringify(Array.from({ length: 100 }, (_, i) => p({ id: i })))).lastPage).toBe(300);
    expect(() => komikSeyler.parsePage("<html>Just a moment...</html>")).toThrow(/JSON/);
  });
});

describe("kapaklar", () => {
  it("Kitapseç ve Kitap Ambarı kartlarından kapak ve ISBN alınır", () => {
    const k = kitapsec.parsePage(`<div class="Ks_UrunSatir" id="5"><meta itemprop="url" content="https://www.kitapsec.com/Products/n.html"><meta itemprop="image" content="https://cdn.kitapsec.com/image/urun/1.webp"><meta itemprop="sku" content="9786055686390"><meta itemprop="price" content="181.00"><a class="text">Naruto 1. Cilt</a><span class="yynImg"><a title="Gerekli Şeyler"></a></span></div>`);
    expect(k.items[0].coverUrl).toBe("https://cdn.kitapsec.com/image/urun/1.webp");
    const a = kitapAmbari.parsePage(`<div class="Product" data-prd-barcode="9786258630657"><img class="prd_img lazy" src="/i/1x1.png" data-src="https://d31bmgqpw6lr6h.cloudfront.net/images/products/a.webp"><a class="button_add_to_cart"></a><div class="Product-content"><div class="name"><a href="https://www.kitapambari.com/nagi-1">Blue Lock: Episode Nagi Cilt 1</a></div><div class="publisher">Komik Şeyler</div><span class="price price_sale" data-price="196.00"></span></div></div>`);
    expect(a.items[0]).toMatchObject({ coverUrl: "https://d31bmgqpw6lr6h.cloudfront.net/images/products/a.webp", isbn: "9786258630657" });
  });
  it("ISBN aramasında yalnızca ISBN'i birebir aynı ürünün sayfası açılır", () => {
    const html = `<div class="Ks_UrunSatir"><meta itemprop="sku" content="9786258630664"><meta itemprop="url" content="https://www.kitapsec.com/Products/x.html"></div>
      <div class="Ks_UrunSatir"><meta itemprop="sku" content="9786258630657"><meta itemprop="url" content="https://www.kitapsec.com/Products/y.html"></div>`;
    expect(kitapsecProductForIsbn(html, "9786258630657")).toBe("https://www.kitapsec.com/Products/y.html");
    expect(kitapsecProductForIsbn(html, "9786258630923")).toBeNull();
    expect(kitapsecProductForIsbn(html.replace("www.kitapsec.com", "evil.example"), "9786258630664")).toBeNull();
  });
  it("Kitapseç ürün sayfasından büyük kapak alınır", () => {
    const page = `<img src="https://cdn.kitapsec.com/image/urun/kucuk.webp"><div id="dtyResimlerIc"><a class="lightbox imageDiv" href="https://cdn.kitapsec.com/image/urun/buyuk.webp"><img></a></div>`;
    expect(kitapsecPageCover(page)).toBe("https://cdn.kitapsec.com/image/urun/buyuk.webp");
    expect(kitapsecPageCover(page.replaceAll("cdn.kitapsec.com", "evil.example"))).toBeNull();
  });
});

describe("D&R ISBN kapak araması", () => {
  const page = `<meta property="og:image" content="https://i.dr.com.tr/cache/500x400-0/originals/0002250489001-1.jpg" /><script>{"gtin13": "9786258630657"}</script>`;
  it("gtin13 aynıysa büyük kapağı alır, değilse almaz", () => {
    expect(drCoverForIsbn(page, "9786258630657")).toBe("https://i.dr.com.tr/cache/600x600-0/originals/0002250489001-1.jpg");
    expect(drCoverForIsbn(page, "9786258630923")).toBeNull();
    expect(drCoverForIsbn(page.replace("i.dr.com.tr", "evil.example"), "9786258630657")).toBeNull();
  });
  it("robots.txt istisnası yalnızca ISBN araması için", async () => {
    const { parseRobots, robotsAllows } = await import("./http");
    const { rules } = parseRobots("User-agent: *\nDisallow: /search?");
    expect(robotsAllows(rules, "/search?q=9786258630657")).toBe(false);
    const allow = /^\/search\?q=97[89]\d{10}$/;
    expect(allow.test("/search?q=9786258630657")).toBe(true);
    expect(allow.test("/search?q=naruto")).toBe(false);
  });
});
