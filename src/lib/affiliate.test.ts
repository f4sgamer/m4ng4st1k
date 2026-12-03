import { describe, expect, it } from "vitest";
import {
  buildMangaSearchQuery,
  buildPartnerTargetUrl,
  hasConfiguredAffiliate,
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
  it("Türkçe manga arama sorgusunu temiz biçimde üretir", () => {
    expect(buildMangaSearchQuery({ seriesTitle: "Berserk", number: 1, label: null })).toBe("Berserk 1 manga");
    expect(buildMangaSearchQuery({ seriesTitle: "Monster", number: 2, label: "3-4" })).toBe("Monster 3-4 manga");
    expect(buildMangaSearchQuery({ seriesTitle: "Tekin Manga", number: 1, label: null })).toBe("Tekin Manga 1");
    expect(buildMangaSearchQuery({ seriesTitle: "One Piece" })).toBe("One Piece manga");
  });

  it("Amazon.com.tr için tag parametresini doğrudan arama adresine ekler", () => {
    const out = buildPartnerTargetUrl(
      {
        searchTemplate: "https://www.amazon.com.tr/s?k={query}&i=stripbooks",
        tagParam: "tag",
        trackingTag: "mangastik-21",
        affiliateTemplate: null,
      },
      "Berserk 1 manga",
    );
    expect(out).toBe("https://www.amazon.com.tr/s?k=Berserk+1+manga&i=stripbooks&tag=mangastik-21");
  });

  it("Trendyol için deeplink şablonu, sorgu parametresi ve sabit ty.gl linkini destekler", () => {
    const deeplink = buildPartnerTargetUrl(
      {
        searchTemplate: "https://www.trendyol.com/sr?q={query}",
        tagParam: null,
        trackingTag: null,
        affiliateTemplate: "https://ad.admitad.com/g/xyz/?ulp={url}",
      },
      "Jujutsu Kaisen 5 manga",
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
