import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { parseRssXml } from "./news";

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
