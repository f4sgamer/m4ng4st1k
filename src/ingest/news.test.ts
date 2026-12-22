import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { isFairNews, isMangaNews, isSameStory, titleWords, matchCatalogSeries, NEWS_FEEDS, parseRssXml, parseWpJson } from "./news";

describe("Manga haber ayrıştırıcı ve seri eşleştirici", () => {
  it("yalnızca Türkçe haber kaynaklarını barındırır", () => {
    assert.ok(NEWS_FEEDS.length >= 10);
    assert.ok(NEWS_FEEDS.every((f) => f.language === "tr"));
  });

  it("genel Türkçe kaynakta yalnızca manga/anime haberlerini geçirir, ilgisiz oyun/TCG haberlerini eler", () => {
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
          <title>Cyberpunk TCG Turnuva Takvimi Açıklandı</title>
          <link>https://frpnet.net/haber/cyberpunk-tcg</link>
          <description>Kart oyunu turnuvası başlıyor.</description>
          <pubDate>Mon, 01 Dec 2025 09:30:00 +0300</pubDate>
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
    assert.equal(isMangaNews("Marvel Tokon Fighting Souls İnceleme", "Dövüş oyunu incelemesi"), false);
  });

  it("WordPress REST API verisinden görsel, özet ve öne çıkan detayı çıkarır", () => {
    const out = parseWpJson(
      [
        {
          link: "https://frpnet.net/haber/one-piece-yeni",
          date_gmt: "2026-12-03T10:00:00",
          title: { rendered: "The One Piece Animesinden Yeni Fragman Geldi" },
          content: {
            rendered:
              "<p>WIT Studio tarafından hazırlanan yeni One Piece animesi için resmi çıkış tarihi 2027 Şubat olarak duyuruldu ve yeni seslendirme kadrosu tanıtıldı.</p>",
          },
          _embedded: { "wp:featuredmedia": [{ source_url: "https://frpnet.net/img/op.jpg" }] },
        },
      ],
      { source: "FRPNET", url: "https://frpnet.net/wp-json/wp/v2/posts", language: "tr", kind: "wp", mangaDedicated: false },
    );
    assert.equal(out.length, 1);
    assert.equal(out[0].imageUrl, "https://frpnet.net/img/op.jpg");
    assert.ok((out[0].highlight ?? "").includes("2027"));
  });

  it("İngilizce ve Türkçe seri adlarını katalog serileriyle doğru eşleştirir", () => {
    const catalog = [
      { id: 10, title: "Titana Saldırı", aliases: [], author: "Hajime Isayama" },
      { id: 20, title: "İblis Keser", aliases: [], author: "Koyoharu Gotouge" },
      { id: 30, title: "One Piece", aliases: [], author: "Eiichiro Oda" },
    ];
    assert.deepEqual(
      matchCatalogSeries("Attack on Titan Stüdyosundan Yeni Anime Duyurusu", "WIT Studio ve Hajime Isayama gündemde.", catalog),
      [10],
    );
    assert.deepEqual(
      matchCatalogSeries("Demon Slayer Yeni Filmi Gişe Rekoru Kırdı", "Kimetsu no Yaiba serisi zirvede.", catalog),
      [20],
    );
    assert.deepEqual(
      matchCatalogSeries("Eiichiro Oda yeni röportajında finali anlattı", "Ünlü mangaka serinin sonuna yaklaşıldığını söyledi.", catalog),
      [30],
    );
  });

  it("mangaka adı taşıyan başka bir kitabı serinin haberine bağlamaz", () => {
    const title = "Chainsaw Man 2. Sezon 2027 Yazında Başlayacak";
    const chainsaw = { id: 2, title: "Chainsaw Man", aliases: [], author: "Tatsuki Fujimoto" };
    for (const author of ["Tatsuki Fujimoto", null]) {
      const stories = { id: 1, title: "Tatsuki Fujimoto Kısa Hikayeler Koleksiyonu: 17", aliases: [], author };
      assert.equal(matchCatalogSeries(title, null, [stories, chainsaw], 1)[0], 2);
    }
  });

  it("anime fuarı, festival, cosplay ve imza günü haberlerini tanır; oyun ve film festivallerini eler", () => {
    const yes = [
      "COMiKON İstanbul 2019, “İlham Ver” Sloganıyla Dolu Dolu Geliyor",
      "Gerekli Şeyler Manga Anime Festivali, 3-4 Eylül’de Ankara’da!",
      "Ümraniye’de Japon Kültür Festivali’ne saldırı düzenlendi",
      "Mangaka Tite Kubo İmza Günü Düzenliyor",
      "Anime dünyasının kostümleri İzmir Fuarı'nda yarıştı",
      "Konoha Fest bu yıl iki gün sürecek",
      "AnimeJapan 2027 konuk listesi açıklandı",
      "Kimicon Cosplay Etkinliğine Rekor Katılım",
      "Comic Con Astana dünya yıldızları ve binlerce cosplay hayranını Kazakistan'a çekti",
    ];
    for (const t of yes) assert.equal(isFairNews(t, null), true, t);

    assert.equal(
      isFairNews("Başkent Ankara’dan Müjde: Ufukta Bir HÜCON Var!", "Cosplay yarışması ve anime gösterimleri fuarın ana etkinlikleri olacak."),
      true,
    );

    const no = [
      ["BlizzCon 2026’da Geri Dönüyor", "Blizzard oyunlarının yeni duyuruları sahnede olacak."],
      ["Ayvalık Uluslararası Film Festivali’nde animasyon seçkisi", "Anime ve animasyon filmleri gösterilecek."],
      ["Fortnite Out of Time Etkinliği Başladı", null],
      ["Gamescom 2025 Açılış Gecesi’nde Yapılan Tüm Duyurular", "Yeni oyunlar tanıtıldı."],
      ["One Piece 1150. Bölüm Yayınlandı", "Manga serisi yeni arka geçti."],
      ["Sagopa Kajmer ve Manga, İstanbul Festivali'nde aynı sahnede", null],
      ["Bursa Kahve Festivali 2026 Başlıyor: Manga, LVBEL C5 Sahne Alacak", null],
      ["2 Ağustos Manga konseri nerede, İstanbul Festivali Manga konseri saat kaçta?", null],
    ] as const;
    for (const [t, sm] of no) assert.equal(isFairNews(t, sm), false, t);
  });

  it("Google Haberler beslemesinde yayıncı adını kaynak yapar ve başlıktaki eki temizler", () => {
    const xml = `<?xml version="1.0"?><rss version="2.0"><channel>
      <item><title>Kimicon Cosplay Etkinliğine Rekor Katılım - Gazete Merhaba</title>
        <link>https://news.google.com/rss/articles/abc?oc=5</link>
        <pubDate>Sun, 24 Aug 2025 10:00:00 GMT</pubDate>
        <description>&lt;a href="x"&gt;Kimicon Cosplay Etkinliğine Rekor Katılım&lt;/a&gt;</description>
        <source url="https://www.gazetemerhaba.com">Gazete Merhaba</source></item>
    </channel></rss>`;
    const out = parseRssXml(xml, { source: "Google Haberler", url: "x", language: "tr", kind: "gnews", mangaDedicated: false, fairOnly: true });
    assert.equal(out.length, 1);
    assert.equal(out[0].title, "Kimicon Cosplay Etkinliğine Rekor Katılım");
    assert.equal(out[0].source, "Gazete Merhaba");
    assert.equal(out[0].summary, null);
    assert.equal(out[0].topic, "fuar");
  });

  it("farklı yayıncıların aynı etkinlik haberini tek habere indirir", () => {
    const a = titleWords("Ümraniye’de Japon kültürü festivaline tekbirlerle saldırı");
    assert.equal(isSameStory(a, titleWords("Ümraniye’de Japon Kültür Festivali’ne saldırı düzenlendi")), true);
    assert.equal(isSameStory(a, titleWords("Ümraniye’de anime festivalinde gerginlik! Saldırı sonrası etkinlik erken sonlandırıldı")), true);
    assert.equal(
      isSameStory(titleWords("Dolu dolu programıyla COMIKON-İstanbul Fest"), titleWords("Yeni dünya festivali Comikon İstanbul başlıyor")),
      false,
    );
  });

  it("fuar odaklı sorgularda yalnızca fuar haberlerini, genel kaynaklarda fuar haberlerini de kabul eder", () => {
    const posts = [
      { link: "https://frpnet.net/a", date_gmt: "2026-10-20T10:00:00", title: { rendered: "Comikon İstanbul Geliyor!" }, content: { rendered: "<p>Cosplay yarışması ve mangaka konukları.</p>" } },
      { link: "https://frpnet.net/b", date_gmt: "2026-10-21T10:00:00", title: { rendered: "Jujutsu Kaisen Yeni Cilt Duyuruldu" }, content: { rendered: "<p>Manga serisinin yeni cildi.</p>" } },
    ];
    const fairOnly = parseWpJson(posts, { source: "FRPNET", url: "x", language: "tr", kind: "wp", mangaDedicated: false, fairOnly: true });
    assert.deepEqual(fairOnly.map((x) => x.url), ["https://frpnet.net/a"]);
    assert.equal(fairOnly[0].topic, "fuar");

    const general = parseWpJson(posts, { source: "FRPNET", url: "x", language: "tr", kind: "wp", mangaDedicated: false });
    assert.deepEqual(general.map((x) => [x.url, x.topic]), [["https://frpnet.net/a", "fuar"], ["https://frpnet.net/b", null]]);
  });
});
