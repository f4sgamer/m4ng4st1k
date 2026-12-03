import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { parseRssXml } from "./news";
import { classifySecondhand, isExcludedSecondhand, type CatalogSeriesRef } from "./secondhand";

const CATALOG: CatalogSeriesRef[] = [
  { id: 1, title: "Berserk", aliases: [] },
  { id: 2, title: "One Piece", aliases: ["Onepiece"] },
  { id: 3, title: "Chainsaw Man", aliases: ["Testere Adam"] },
  { id: 4, title: "Jujutsu Kaisen", aliases: ["JJK"] },
];

describe("İkinci el sınıflandırma ve yasaklı ifade filtresi", () => {
  it("özel ilan ve satın almayın ibarelerini başlık veya açıklamada reddeder", () => {
    assert.equal(isExcludedSecondhand("Özel İlan Berserk 1. cilt"), true);
    assert.equal(isExcludedSecondhand("Manga paketi", "Lütfen bu ilanı satın almayın, kişi için açıldı"), true);
    assert.equal(isExcludedSecondhand("One Piece 3. Cilt", "Rezervedir almayınız"), true);
    assert.equal(isExcludedSecondhand("Chainsaw Man 1. Cilt", "Tertemiz okunmuş"), false);

    const rejected = classifySecondhand(
      {
        platform: "dolap",
        externalId: "x1",
        url: "https://dolap.com/urun/x1",
        title: "Özel ilan — Berserk 1",
      },
      CATALOG,
    );
    assert.equal(rejected.ok, false);
  });

  it("önce başlıktan seri adını ve cilt numarasını okur", () => {
    const res = classifySecondhand(
      {
        platform: "sahibinden",
        externalId: "s1",
        url: "https://www.sahibinden.com/ilan/s1",
        title: "Berserk 4. Cilt Sıfır Ayarında",
      },
      CATALOG,
    );
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.seriesId, 1);
      assert.equal(res.volumeNumber, 4);
      assert.equal(res.matchSource, "title");
      assert.equal(res.unlisted, false);
    }
  });

  it("başlık genelse açıklamadan seriyi bulur", () => {
    const res = classifySecondhand(
      {
        platform: "letgo",
        externalId: "l1",
        url: "https://www.letgo.com/item/l1",
        title: "Temiz Manga Seti",
        description: "İçinde Chainsaw Man 2. cilt bulunuyor, hasarsız.",
      },
      CATALOG,
    );
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.seriesId, 3);
      assert.equal(res.volumeNumber, 2);
      assert.equal(res.matchSource, "description");
      assert.equal(res.unlisted, false);
    }
  });

  it("başlık ve açıklamada seri adı geçmeyen manga ilanını Listelenmemiş İlanlar kategorisine ayırır", () => {
    const res = classifySecondhand(
      {
        platform: "gardrops",
        externalId: "g1",
        url: "https://www.gardrops.com/kitap/g1",
        title: "Karışık Çizgi Roman ve Manga Paketi",
        description: "Evdeki eski ciltler toplu satılık.",
      },
      CATALOG,
    );
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.seriesId, null);
      assert.equal(res.matchSource, "unlisted");
      assert.equal(res.unlisted, true);
    }
  });

  it("manga/çizgi romanla ilgisiz ürünleri reddeder", () => {
    const res = classifySecondhand(
      {
        platform: "sahibinden",
        externalId: "b1",
        url: "https://www.sahibinden.com/ilan/b1",
        title: "Temiz Dağ Bisikleti 26 Jant",
        description: "Az kullanıldı",
      },
      CATALOG,
    );
    assert.equal(res.ok, false);
  });
});

describe("Manga haber RSS ayrıştırıcı", () => {
  it("genel Türkçe kaynakta yalnızca manga/anime haberlerini geçirir", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0"><channel>
        <item>
          <title>Berserk Yeni Cilt Duyuruldu</title>
          <link>https://kayiprihtim.com/haber/berserk-yeni</link>
          <description><![CDATA[<p>Kült <b>manga</b> serisi için yeni cilt tarihi açıklandı.</p>]]></description>
          <pubDate>Mon, 01 Dec 2025 10:00:00 +0300</pubDate>
        </item>
        <item>
          <title>Klasik Polisiye Roman Önerileri</title>
          <link>https://kayiprihtim.com/haber/polisiye</link>
          <description>Agatha Christie kitapları.</description>
          <pubDate>Mon, 01 Dec 2025 09:00:00 +0300</pubDate>
        </item>
      </channel></rss>`;
    const parsed = parseRssXml(xml, {
      source: "Kayıp Rıhtım",
      url: "https://kayiprihtim.com/feed/",
      language: "tr",
      mangaDedicated: false,
    });
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].title, "Berserk Yeni Cilt Duyuruldu");
    assert.equal(parsed[0].summary, "Kült manga serisi için yeni cilt tarihi açıklandı.");
  });
});
