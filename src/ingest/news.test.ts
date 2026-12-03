import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { NEWS_FEEDS, parseRssXml } from "./news";

describe("Manga haber RSS ayrıştırıcı", () => {
  it("yalnızca Türkçe haber kaynaklarını barındırır", () => {
    assert.ok(NEWS_FEEDS.length >= 4);
    assert.ok(NEWS_FEEDS.every((f) => f.language === "tr"));
  });

  it("genel Türkçe kaynakta yalnızca manga/anime haberlerini geçirir ve öne çıkan detayı çıkarır", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>
        <item>
          <title>Berserk Yeni Cilt Duyuruldu</title>
          <link>https://kayiprihtim.com/haber/berserk-yeni</link>
          <description><![CDATA[<p>Kült <b>manga</b> serisi için yeni cilt tarihi açıklandı.</p>]]></description>
          <content:encoded><![CDATA[<p>Kült <b>manga</b> serisi için yeni cilt tarihi açıklandı. Yayınevi resmi duyurusunda 2026 Ekim ayında Türkçe baskının raflarda olacağını belirtti ve koleksiyonerlere özel poster müjdesi verdi.</p>]]></content:encoded>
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
    assert.ok((parsed[0].summary ?? "").includes("2026 Ekim ayında"));
    assert.ok((parsed[0].highlight ?? "").includes("2026 Ekim"));
  });
});

