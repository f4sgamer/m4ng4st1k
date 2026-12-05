import { describe, expect, it } from "vitest";
import {
  buildAmazonProductUrl,
  buildMangaSearchQuery,
  buildPartnerTargetUrl,
  extractAmazonAsin,
  hasConfiguredAffiliate,
  isAmznShortUrl,
  isbn10ToIsbn13,
  isbn13ToIsbn10,
  normalizeAmazonAsin,
  parseAmazonImportLine,
  validateAffiliateTemplate,
} from "./affiliate";
import { affiliateUrl } from "./pricing";

describe("affiliateUrl genişletilmiş biçimler", () => {
  it("sorgu parametresi ekleme (?key=val) şablonunu mevcut parametrelerle birleştirir", () => {
    expect(affiliateUrl("https://www.amazon.com.tr/dp/B001?th=1", "?tag=mangastik-21")).toBe(
      "https://www.amazon.com.tr/dp/B001?th=1&tag=mangastik-21",
    );
    expect(affiliateUrl("https://www.kitapyurdu.com/kitap/1", "?utm_source=mangastik&ref=af")).toBe(
      "https://www.kitapyurdu.com/kitap/1?utm_source=mangastik&ref=af",
    );
  });

  it("{url} ve {raw_url} yer tutucularını destekler", () => {
    expect(affiliateUrl("https://www.trendyol.com/sr?q=berserk", "https://ad.admitad.com/g/abc/?ulp={url}")).toBe(
      "https://ad.admitad.com/g/abc/?ulp=https%3A%2F%2Fwww.trendyol.com%2Fsr%3Fq%3Dberserk",
    );
    expect(affiliateUrl("https://www.dr.com.tr/kitap/1", "https://go.partner.com/{raw_url}")).toBe(
      "https://go.partner.com/https://www.dr.com.tr/kitap/1",
    );
  });

  it("güvensiz şemaları reddeder", () => {
    expect(affiliateUrl("javascript:alert(1)", "?tag=x")).toBeNull();
    expect(affiliateUrl("https://a.com/x", "javascript:{url}")).toBeNull();
  });
});

describe("pazaryeri ortaklık URL üretici", () => {
  it("Türkçe manga arama sorgusunu temiz biçimde üretir ve ayırıcıları temizler", () => {
    expect(buildMangaSearchQuery({ seriesTitle: "Berserk", number: 1, label: null })).toBe("Berserk 1 manga");
    expect(buildMangaSearchQuery({ seriesTitle: "Monster", number: 2, label: "3-4" })).toBe("Monster 3-4 manga");
    expect(buildMangaSearchQuery({ seriesTitle: "Tekin Manga", number: 1, label: null })).toBe("Tekin Manga 1");
    expect(buildMangaSearchQuery({ seriesTitle: "One Piece" })).toBe("One Piece manga");
    expect(buildMangaSearchQuery({ seriesTitle: "Your Lie in April / Nisan Yalanı", number: 1, label: null })).toBe(
      "Your Lie in April Nisan Yalanı 1 manga",
    );
    expect(buildMangaSearchQuery({ seriesTitle: "Goblin Slayer - Goblin Avcısı", number: 6, label: null })).toBe(
      "Goblin Slayer Goblin Avcısı 6 manga",
    );
    expect(buildMangaSearchQuery({ seriesTitle: "D.Gray-man", number: 1, label: null })).toBe("D.Gray-man 1 manga");
  });

  it("Amazon.com.tr için tag parametresini doğrudan arama adresine ekler", () => {
    const out = buildPartnerTargetUrl(
      {
        slug: "amazon-tr",
        homepage: "https://www.amazon.com.tr/",
        searchTemplate: "https://www.amazon.com.tr/s?k={query}&i=stripbooks",
        tagParam: "tag",
        trackingTag: "mangastik-21",
        affiliateTemplate: null,
      },
      "Berserk 1 manga",
    );
    expect(out).toBe("https://www.amazon.com.tr/s?k=Berserk+1+manga&i=stripbooks&tag=mangastik-21");
  });

  it("Amazon.com.tr için doğrulanmış ASIN varsa doğrudan /dp/{ASIN}?tag=... ürün linki üretir", () => {
    const partner = {
      slug: "amazon-tr",
      homepage: "https://www.amazon.com.tr/",
      searchTemplate: "https://www.amazon.com.tr/s?k={query}&i=stripbooks",
      tagParam: "tag",
      trackingTag: "mangastik-21",
      affiliateTemplate: null,
    };
    expect(buildAmazonProductUrl(partner, "6257586496")).toBe(
      "https://www.amazon.com.tr/dp/6257586496?tag=mangastik-21",
    );
    expect(buildPartnerTargetUrl(partner, "Your Lie in April 1 manga", { amazonAsin: "6257586496" })).toBe(
      "https://www.amazon.com.tr/dp/6257586496?tag=mangastik-21",
    );
    expect(buildPartnerTargetUrl(partner, "Your Lie in April 1 manga", { amazonAsin: null })).toBe(
      "https://www.amazon.com.tr/s?k=Your+Lie+in+April+1+manga&i=stripbooks&tag=mangastik-21",
    );
  });

  it("Trendyol için deeplink şablonu, sorgu parametresi ve sabit ty.gl linkini destekler ve amazonAsin'i yok sayar", () => {
    const deeplink = buildPartnerTargetUrl(
      {
        slug: "trendyol",
        homepage: "https://www.trendyol.com/",
        searchTemplate: "https://www.trendyol.com/sr?q={query}",
        tagParam: null,
        trackingTag: null,
        affiliateTemplate: "https://ad.admitad.com/g/xyz/?ulp={url}",
      },
      "Jujutsu Kaisen 5 manga",
      { amazonAsin: "6257586496" },
    );
    expect(deeplink).toBe(
      "https://ad.admitad.com/g/xyz/?ulp=https%3A%2F%2Fwww.trendyol.com%2Fsr%3Fq%3DJujutsu%2520Kaisen%25205%2520manga",
    );

    const fixed = buildPartnerTargetUrl(
      {
        searchTemplate: "https://www.trendyol.com/sr?q={query}",
        tagParam: null,
        trackingTag: null,
        affiliateTemplate: "https://ty.gl/mangastik123",
      },
      "One Piece 1 manga",
    );
    expect(fixed).toBe("https://ty.gl/mangastik123");
  });

  it("şablon doğrulaması geçerli ve geçersiz biçimleri ayırır", () => {
    expect(validateAffiliateTemplate("")).toBeNull();
    expect(validateAffiliateTemplate("?tag=mangastik-21")).toBeNull();
    expect(validateAffiliateTemplate("https://ad.admitad.com/g/1/?ulp={url}")).toBeNull();
    expect(validateAffiliateTemplate("https://ty.gl/abc", { allowFixedUrl: true })).toBeNull();
    expect(validateAffiliateTemplate("https://ty.gl/abc", { allowFixedUrl: false })).not.toBeNull();
    expect(validateAffiliateTemplate("http://insecure.com/?u={url}")).not.toBeNull();
    expect(validateAffiliateTemplate("?")).not.toBeNull();
  });

  it("ortaklık yapılandırma durumunu doğru saptar", () => {
    expect(hasConfiguredAffiliate({ trackingTag: null, affiliateTemplate: null })).toBe(false);
    expect(hasConfiguredAffiliate({ trackingTag: "mangastik-21", affiliateTemplate: null })).toBe(true);
    expect(hasConfiguredAffiliate({ trackingTag: null, affiliateTemplate: "https://ty.gl/x" })).toBe(true);
  });
});

describe("Amazon ASIN, ISBN-10/13 ve toplu içe aktarma yardımcıları", () => {
  it("geçerli ASIN ve ISBN-10 kodlarını normalize eder, geçersizleri reddeder", () => {
    expect(normalizeAmazonAsin("6257586496")).toBe("6257586496");
    expect(normalizeAmazonAsin("625-7586-50-x")).toBe("625758650X");
    expect(normalizeAmazonAsin("b0fmk7h6hq")).toBe("B0FMK7H6HQ");
    expect(normalizeAmazonAsin("9786257586498")).toBeNull();
    expect(normalizeAmazonAsin("mangastik1")).toBeNull();
  });

  it("ISBN-10 ve ISBN-13 dönüşümlerini doğrulama basamağıyla çift yönlü yapar", () => {
    expect(isbn10ToIsbn13("6257586496")).toBe("9786257586498");
    expect(isbn10ToIsbn13("625758650X")).toBe("9786257586504");
    expect(isbn10ToIsbn13("6055686422")).toBe("9786055686420");
    expect(isbn10ToIsbn13("6257586490")).toBeNull();
    expect(isbn10ToIsbn13("B0FMK7H6HQ")).toBeNull();

    expect(isbn13ToIsbn10("9786257586498")).toBe("6257586496");
    expect(isbn13ToIsbn10("9786257586504")).toBe("625758650X");
    expect(isbn13ToIsbn10("9786055686420")).toBe("6055686422");
    expect(isbn13ToIsbn10("9786257586490")).toBeNull();
  });

  it("yalnızca resmi https://amzn.to kısa linklerini kabul eder", () => {
    expect(isAmznShortUrl("https://amzn.to/3Xttbls")).toBe(true);
    expect(isAmznShortUrl("http://amzn.to/3Xttbls")).toBe(false);
    expect(isAmznShortUrl("https://amzn.to.evil.com/3Xttbls")).toBe(false);
    expect(isAmznShortUrl("https://amzn.to/a/b")).toBe(false);
    expect(isAmznShortUrl("https://www.amazon.com.tr/dp/6257586496")).toBe(false);
  });

  it("Amazon.com.tr ürün URL'lerinden ASIN çıkarır ve sahte alan adlarını reddeder", () => {
    expect(
      extractAmazonAsin(
        "https://www.amazon.com.tr/Your-Lie-April-Nisan-Yalan%C4%B1/dp/6257586496?tag=mangastik-21&linkCode=as4&ref_=onb_gen_lnk",
      ),
    ).toBe("6257586496");
    expect(extractAmazonAsin("https://www.amazon.com.tr/gp/product/B0FMK7H6HQ/ref=abc")).toBe("B0FMK7H6HQ");
    expect(extractAmazonAsin("https://amazon.com.tr/gp/aw/d/625758650x")).toBe("625758650X");
    expect(extractAmazonAsin("https://evil.com/dp/6257586496")).toBeNull();
    expect(extractAmazonAsin("https://amazon.com.tr.evil.com/dp/6257586496")).toBeNull();
  });

  it("toplu içe aktarma satırlarını tüm desteklenen biçimlerde ayrıştırır", () => {
    expect(parseAmazonImportLine("")).toBeNull();
    expect(parseAmazonImportLine("# yorum satırı")).toBeNull();

    expect(parseAmazonImportLine("https://amzn.to/3Xttbls")).toEqual({
      targetSlug: null,
      targetIsbn: null,
      shortUrl: "https://amzn.to/3Xttbls",
      asin: null,
      raw: "https://amzn.to/3Xttbls",
    });

    expect(
      parseAmazonImportLine("https://mangastik.com/manga/berserk-cilt-1 | https://amzn.to/3Xttbls"),
    ).toEqual({
      targetSlug: "berserk-cilt-1",
      targetIsbn: null,
      shortUrl: "https://amzn.to/3Xttbls",
      asin: null,
      raw: "https://mangastik.com/manga/berserk-cilt-1 | https://amzn.to/3Xttbls",
    });

    expect(
      parseAmazonImportLine("9786257586498, https://www.amazon.com.tr/dp/B0FMK7H6HQ?tag=mangastik-21"),
    ).toEqual({
      targetSlug: null,
      targetIsbn: "9786257586498",
      shortUrl: null,
      asin: "B0FMK7H6HQ",
      raw: "9786257586498, https://www.amazon.com.tr/dp/B0FMK7H6HQ?tag=mangastik-21",
    });

    expect(parseAmazonImportLine("your-lie-in-april-nisan-yalani-cilt-1 6257586496")).toEqual({
      targetSlug: "your-lie-in-april-nisan-yalani-cilt-1",
      targetIsbn: null,
      shortUrl: null,
      asin: "6257586496",
      raw: "your-lie-in-april-nisan-yalani-cilt-1 6257586496",
    });
  });
});
