import { describe, expect, it } from "vitest";
import { detectPreorder, dr, kitapyurdu, parsePrice, type RawItem } from "./adapters";
import { parseRobots, robotsAllows } from "./http";
import { Matcher } from "./match";
import { isbn13, mangaFilter, parseBoxSet, parseTitle, publisherKey, seriesKey } from "./parse";
import { volumeName, volumeShort } from "@/lib/text";

describe("başlık", () => {
  it.each([
    ["Berserk 20", "Berserk", 20],
    ["Berserk Cilt 1", "Berserk", 1],
    ["Blue Lock Cilt - 19", "Blue Lock", 19],
    ["Yotsuba 5.Cilt", "Yotsuba", 5],
    ["Jujutsu Kaisen 21. Cilt / Tokyo 2 Numaralı Koloni", "Jujutsu Kaisen", 21],
    ["Mob Psycho 100-2.Cilt", "Mob Psycho 100", 2],
    ["Beklenen 2 - Bir Siyer Mangası", "Beklenen", 2],
    ["Oldman Bölüm - 3", "Oldman", 3],
    ["Aşkın İkinci Şansı: Bir Prens 2. Kitap", "Aşkın İkinci Şansı: Bir Prens", 2],
    ["Kaiju No: 8 - 8 No'lu Canavar 9", "Kaiju No: 8 - 8 No'lu Canavar", 9],
    ["Naruto Vol. 3", "Naruto", 3],
    ["Naruto #4", "Naruto", 4],
    ["Kızıl İblisin Dönüşü-1", "Kızıl İblisin Dönüşü", 1],
    ["Her Şeyi Savuştur-İkinci Cilt", "Her Şeyi Savuştur", 2],
    ["Dragon Ball 25-26", "Dragon Ball", 25],
    ["Old Boy 7.ve 8.Cilt", "Old Boy", 7],
    ["K - On! Cilt 3 - 4", "K - On!", 3],
    ["Another 1. ve 2. Dönem", "Another", 1],
    ["Another 3.&4. Dönem", "Another", 3],
    ["Zombie Makeout Club İkinci Kitap - Ölüm Kafası", "Zombie Makeout Club", 2],
    ["Yamada - Kun İle Aşk Hikayem Seviye 999 Cilt 2", "Yamada - Kun İle Aşk Hikayem Seviye 999", 2],
    ["Zom 100 Cilt 10 / Ölülerin Yapılacaklar Listesi", "Zom 100", 10],
    ["Yeni Geçit Cilt – 1", "Yeni Geçit", 1],
    ["Solo Leveling Webtoon Cilt 5 - 2.Hamur Ana Kapak", "Solo Leveling Webtoon", 5],
    ["İnsanlığımı Yitirirken", "İnsanlığımı Yitirirken", null],
    ["Cyberpunk 2077: Tesadüfe Yer Yok", "Cyberpunk 2077: Tesadüfe Yer Yok", null],
    ["Soichi - Bez Ciltli", "Soichi - Bez Ciltli", null],
  ])("%s", (t, series, number) => expect(parseTitle(t)).toMatchObject({ series, number }));
  it("ikili cilt ve dönem etiketi", () => {
    expect(parseTitle("Dragon Ball 3- 4").label).toBe("3-4");
    expect(parseTitle("Another 1. ve 2. Dönem").label).toBe("1-2");
    expect(parseTitle("Another 3.&4. Dönem").label).toBe("3-4");
  });
  it("yazım hatası normalizasyonu", () => {
    expect(seriesKey("Seninle İçtiğim Sgara")).toBe(seriesKey("Seninle İçtiğim Sigara"));
    expect(seriesKey("Büyücü Kız Madoka Magica - Hayeletlerin Ayaklanışı")).toBe(
      seriesKey("Büyücü Kız Madoka Magica - Hayaletlerin Ayaklanışı"),
    );
  });
  it("ön sipariş tespiti", () => {
    expect(detectPreorder("Ön Sipariş - Berserk 21", null)).toBe(true);
    expect(detectPreorder("Normal ürün", "2099-05-01")).toBe(true);
    expect(detectPreorder("Normal ürün", "2024-01-01")).toBe(false);
  });
  it("takma adlar", () => expect(parseTitle("Ölüm Defteri / Death Note 1").aliases).toEqual(["Ölüm Defteri", "Death Note"]));
});

const item = (o: Partial<RawItem>): RawItem => ({
  externalId: "1", url: "", title: "Berserk 1", author: null, publisher: "Athica", category: "Kitap > Manga", language: "Türkçe",
  price: 1, listPrice: null, inStock: true, coverUrl: null, releaseDate: null, isbn: null, ...o,
});
describe("filtre", () => {
  it.each([
    [{}, true], [{ category: "Kitap > Roman" }, false], [{ language: "İngilizce" }, false], [{ title: "Naruto Artbook" }, false],
    [{ title: "Titana Saldırı 1 - 5 - Manga Set" }, false], [{ title: "Kendi Manganızı Çizin" }, false], [{ title: "Barbar Conan 1" }, false], [{ title: "Teogonia - Cilt 3 - Cilt 4 - 2 Kitap Bir Arada" }, false],
    [{ title: "JoJo Part 1 + Part 2 Bunkobon Kutulu Set" }, true], [{ title: "Naruto Kutulu Defter" }, false], [{ title: "Star Wars Kutu Seti" }, false],
    [{ title: "Yakuzanın Çocuk Bakım Rehberi 5" }, true], [{ title: "Görevimiz Hijyen - Süper Kızlar Takımı 1" }, true],
  ])("%o", (o, ok) => expect(mangaFilter(item(o)).ok).toBe(ok));
  it("yayınevi anahtarı", () => {
    expect(publisherKey("ATHİCA YAYINLARI")).toBe(publisherKey("Athica"));
    expect(publisherKey("KAYIPKITA")).toBe(publisherKey("Kayıp Kıta Yayınları"));
    expect(publisherKey("AKILÇELEN KİTAPLAR")).toBe(publisherKey("Akıl Çelen"));
  });
  it("isbn ve fiyat", () => {
    expect(isbn13("978-625-6335-42-4")).toBe("9786256335424");
    expect(isbn13("9786256335425")).toBeNull();
    expect(parsePrice("1.234,50 TL")).toBe(123450);
    expect(parsePrice("176,32TL")).toBe(17632);
    expect(parsePrice("yok")).toBeNull();
  });
});

describe("robots", () => {
  const { rules } = parseRobots("User-agent: *\nDisallow: /search?\nDisallow: /*?SortOrder=\nAllow: /a/b\nDisallow: /a\n\nUser-agent: ClaudeBot\nDisallow: /");
  it.each([["/kategori/manga?Page=2", true], ["/search?q=1", false], ["/kategori/manga?SortOrder=1", false], ["/a/b", true], ["/a/c", false]])(
    "%s", (p, ok) => expect(robotsAllows(rules, p)).toBe(ok));
});

describe("eşleştirme", () => {
  const make = () => {
    const m = new Matcher();
    m.addSeries({ id: 1, title: "Ölüm Defteri / Death Note", aliases: ["Ölüm Defteri", "Death Note"], publisherId: 1, author: "Tsugumi Ohba" });
    m.addVolume({ id: 10, seriesId: 1, number: 1, isbn: "9786256335424" });
    m.markStore(1, 1);
    return m;
  };
  const inp = { storeId: 2, title: "Death Note 1", author: "Tsugumi Ohba", publisherId: 1, isbn: null };
  it("ISBN önceliklidir", () => expect(make().decide({ ...inp, title: "bambaşka", publisherId: 9, isbn: "9786256335424" })).toMatchObject({ kind: "volume", volumeId: 10, reason: "isbn" }));
  it("takma adla eşleşir", () => expect(make().decide(inp)).toMatchObject({ kind: "volume", volumeId: 10 }));
  it("yeni cilt", () => expect(make().decide({ ...inp, title: "Death Note Cilt 2" })).toMatchObject({ kind: "newVolume", seriesId: 1, number: 2 }));
  it("yazım farkı + aynı yazar", () => expect(make().decide({ ...inp, title: "Ölüm Defterii 1" })).toMatchObject({ kind: "volume" }));
  it("farklı yayınevi ayrı seridir", () => expect(make().decide({ ...inp, publisherId: 2 })).toMatchObject({ kind: "newSeries" }));
  it("şüpheli ad onaya düşer", () => expect(make().decide({ ...inp, title: "Death Note Kısa Öyküler 1" })).toMatchObject({ kind: "pending" }));
  it("kutulu set yeni seri açar", () => expect(make().decide({ ...inp, title: "JoJo Part 1 + Part 2 Bunkobon Kutulu Set", publisherId: 3 }))
    .toMatchObject({ kind: "newSeries", title: "JoJo", label: "Part 1 + Part 2 Bunkobon Kutulu Set", isSet: true }));
  it("kutulu set mevcut seriye ayrı ürün olarak bağlanır", () => {
    const m = make();
    expect(m.decide({ ...inp, title: "Death Note Kutulu Set" })).toMatchObject({ kind: "newVolume", seriesId: 1, number: 1, isSet: true, label: "Kutulu Set" });
    m.addVolume({ id: 11, seriesId: 1, number: 1, isbn: null, isSet: true, label: "Kutulu Set" });
    expect(m.decide({ ...inp, title: "Death Note Kutulu Set" })).toMatchObject({ kind: "volume", volumeId: 11 });
    expect(m.decide({ ...inp, title: "Death Note Sert Kapaklı Kutulu Set" })).toMatchObject({ kind: "newVolume", isSet: true });
    expect(m.decide(inp)).toMatchObject({ kind: "volume", volumeId: 10 });
  });
  it("numarası ortada kalan başlık yeni seri açmaz", () => {
    const m = make();
    m.addSeries({ id: 2, title: "Noragami", aliases: ["Başıboş Tanrı Noragami"], publisherId: 1, author: "Adaçitoka" });
    m.addSeries({ id: 3, title: "GYO", aliases: [], publisherId: 1, author: "Junji İto" });
    m.addSeries({ id: 4, title: "Kuroko'nun Basketbolu", aliases: [], publisherId: 1, author: null });
    m.addVolume({ id: 25, seriesId: 2, number: 5, isbn: null });
    m.addVolume({ id: 30, seriesId: 3, number: 0, isbn: null });
    expect(m.decide({ ...inp, title: "Noragami 5 Başıboş Tanrı" })).toMatchObject({ kind: "volume", volumeId: 25 });
    expect(m.decide({ ...inp, title: "Başıboş Tanrı Noragami 9 Adaçitoka" })).toMatchObject({ kind: "newVolume", seriesId: 2, number: 9 });
    expect(m.decide({ ...inp, title: "Noragami - 6 Adaçitoka" })).toMatchObject({ kind: "newVolume", seriesId: 2, number: 6 });
    expect(m.decide({ ...inp, title: "Kurokonun Basketbolu 7 Tadatoşi Fujimaki" })).toMatchObject({ kind: "newVolume", seriesId: 4, number: 7 });
    expect(m.decide({ ...inp, title: "GYO Junji İto" })).toMatchObject({ kind: "volume", volumeId: 30 });
    expect(m.decide({ ...inp, title: "Noragami 5 Başıboş Tanrı", publisherId: 2 })).toMatchObject({ kind: "newSeries" });
    for (const t of ["Noragami 3 Adet Ayraç", "Cyberpunk 2077 Tesadüfe Yer Yok"]) expect(m.decide({ ...inp, title: t }).kind).not.toBe("newVolume");
  });
  it("katalog dışı mağazada kutulu set seri açmaz", () => expect(make().decide({ ...inp, title: "JoJo Kutulu Set", publisherId: 3, catalogOnly: true })).toMatchObject({ kind: "pending" }));
  it("kutu set adı ve gösterimi", () => {
    expect(parseBoxSet("JoJo Part 1 + Part 2 Bunkobon Sert Kapaklı Kutulu Set")).toEqual({ series: "JoJo", label: "Part 1 + Part 2 Bunkobon Sert Kapaklı Kutulu Set", number: 1 });
    expect(parseBoxSet("Ölüm Defteri / Death Note 1-12 Kutulu Set")).toMatchObject({ series: "Ölüm Defteri / Death Note", number: 1 });
    expect(volumeName("JoJo", 1, "Part 1 + Part 2 Kutulu Set")).toBe("JoJo Part 1 + Part 2 Kutulu Set");
    expect(volumeShort(25, "25-26")).toBe("25-26. Cilt");
  });
  it("özel baskı onaya düşer", () => expect(make().decide({ ...inp, title: "Death Note 1 - Şömizli" })).toMatchObject({ kind: "pending" }));
});

describe("adapter", () => {
  it("Kitapyurdu", () => {
    const r = kitapyurdu.parsePage(`<span>Toplam 20 / 2.292 ürün</span><div class="ky-product" data-product-id="7"><a class="ky-product-cover"><img src="https://img.kitapyurdu.com/v1/getImage/fn:1/wi:200/wh:a"></a>
      <a class="ky-product-title" href="https://www.kitapyurdu.com/kitap/x/7.html?path=1">Berserk 20</a><span class="ky-product-price ky-product-sell-price">176,32<span>TL</span></span><button data-action="add-to-cart"></button>
      <div class="ky-product-details__attribute"><b>Liste Fiyatı</b>: 280,00</div><div class="ky-product-details__attribute"><b>Yayın Tarihi</b>: 20.10.2026</div></div>`);
    expect(r.lastPage).toBe(115);
    expect(r.items[0]).toMatchObject({ externalId: "7", url: "https://www.kitapyurdu.com/kitap/x/7.html", price: 17632, listPrice: 28000, releaseDate: "2026-10-20", inStock: true });
  });
  it("D&R sepet fiyatını alır, yabancı kapak sunucusunu reddeder", () => {
    const r = dr.parsePage(`<div class="js-prd-item" data-id="5" data-category="/kitap/b/urunno=5" data-prd-lang="Türkçe" data-gtm='{"item_name":"Berserk Cilt 1","price":"280.00","item_stock":"Yes","item_category2":"Manga"}'>
      <div class="product-img"><img data-src="https://kotu.example/x.jpg"></div><div class="campaign-price"><span class="campaign-price-old">280,00 TL</span><span>176,12 TL</span></div></div><a href="/kategori/manga?Page=26">`);
    expect(r.lastPage).toBe(26);
    expect(r.items[0]).toMatchObject({ price: 17612, listPrice: 28000, coverUrl: null });
  });
});
