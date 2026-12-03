import { describe, expect, it } from "vitest";
import { Matcher } from "./match";
import { parseTitle } from "./parse";
import { bkmKitap, dropPublisher, gerekliSeyler, idefix, kitapAmbari, kitapsec, pandora, ravza } from "./stores";

describe("ek mağazalar", () => {
  it("idefix yayınevi önekini atar", () => {
    const data = { props: { pageProps: { categoryData: { recordCount: 995, limit: 24, items: [{ brandName: "Athica Yayınları", variants: [{ id: 3, price: 176.12, handleUrl: "/berserk-p-3", stock: 5, originalName: "Athica Yayınları Berserk Cilt 1" }] }, { brandName: "X", variants: [{ id: 4, price: 10, handleUrl: "https://kotu.example/a", stock: 1, originalName: "Y" }] }] } } } };
    const r = idefix.parsePage(`<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script>`);
    expect(r).toMatchObject({ cards: 2, lastPage: 42 });
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ title: "Berserk Cilt 1", price: 17612, inStock: true, publisher: "Athica Yayınları" });
  });
  it("Ravza (T-Soft)", () => {
    const r = ravza.parsePage(`Toplam <span class="b">726</span> ürün bulunmaktadır.<div class="product-item"><a class="product-title" href="/mashle-8">Mashle 8</a><a class="brand-title">Akılçelen Kitaplar</a>
      <span class="product-price-not-discounted">230,00</span><span class="product-price">188,60</span><span class="add-to-cart-btn"></span></div>`);
    expect(r.lastPage).toBe(23);
    expect(r.items[0]).toMatchObject({ price: 18860, listPrice: 23000, url: "https://www.ravzakitap.com/mashle-8" });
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
  it("BKM Kitap (T-Soft)", () => {
    const r = bkmKitap.parsePage(`Toplam <span>64</span> ürün<div class="product-item"><a class="product-title" href="/berserk-1">Berserk 1. Cilt</a><a class="brand-title">Athica</a><span class="product-price-not-discounted">320,00 TL</span><span class="product-price">240,00 TL</span><span class="add-to-cart-btn"></span></div>`);
    expect(r.lastPage).toBe(2);
    expect(r.items[0]).toMatchObject({ title: "Berserk 1. Cilt", price: 24000, listPrice: 32000, inStock: true, url: "https://www.bkmkitap.com/berserk-1" });
  });
  it("Pandora", () => {
    const r = pandora.parsePage(`<div class="kitap-item" data-id="91" data-isbn="9786055686390"><div class="kitap-adi"><a href="/kitap/uzumaki/91">Uzumaki 1. Cilt</a></div><div class="yazar">Junji Ito</div><div class="yayinevi">Komikşeyler</div><span class="liste-fiyati">280,00 TL</span><span class="indirimli-fiyat">210,00 TL</span><button class="sepete-ekle">Sepete Ekle</button></div><a href="?sayfa=5">`);
    expect(r.lastPage).toBe(5);
    expect(r.items[0]).toMatchObject({ externalId: "91", isbn: "9786055686390", price: 21000, listPrice: 28000, inStock: true });
  });
  it("iki cilt bir arada & ile", () => expect(parseTitle("Dragon Ball 3&4.Cilt")).toMatchObject({ series: "Dragon Ball", number: 3, label: "3-4" }));
});
