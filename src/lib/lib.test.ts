import { describe, expect, it } from "vitest";
import { fold, searchTokens, slugify } from "./text";
import { affiliateUrl, compareOffers, discountPct, shippingFor } from "./pricing";

describe("metin", () => {
  it("Türkçe karakterleri sadeleştirir", () => {
    expect(fold("ÇİZGİ Işık Ğüş")).toBe("cizgi isik gus");
    expect(fold("INUYASHA")).toBe(fold("ınuyasha"));
    expect(slugify("Akıl Çelen")).toBe("akil-celen");
  });
  it("arama dolgu kelimelerini atar", () => {
    expect(searchTokens("Berserk 1. Cilt")).toEqual(["berserk", "1"]);
  });
});

describe("fiyat", () => {
  const base = { price: 20000, listingShipping: null, storeShipping: 4000, freeThreshold: 30000 };
  it("kargo kuralları", () => {
    expect(shippingFor(base)).toBe(4000);
    expect(shippingFor({ ...base, price: 30000 })).toBe(0);
    expect(shippingFor({ ...base, listingShipping: 0 })).toBe(0);
    expect(shippingFor({ ...base, freeThreshold: null, price: 99999 })).toBe(4000);
  });
  it("indirim", () => {
    expect(discountPct(80, 100)).toBe(20);
    expect(discountPct(120, 100)).toBe(0);
    expect(discountPct(100, null)).toBe(0);
  });
  it("stoktakiler önce, sonra ucuzdan pahalıya", () => {
    const l = [
      { inStock: false, price: 1, total: 1 },
      { inStock: true, price: 5, total: 9 },
      { inStock: true, price: 5, total: 5 },
    ].sort(compareOffers);
    expect(l.map((x) => x.total)).toEqual([5, 9, 1]);
  });
  it("affiliate linki", () => {
    expect(affiliateUrl("https://a.com/x?y=1", "https://t.co/?u={url}")).toBe("https://t.co/?u=https%3A%2F%2Fa.com%2Fx%3Fy%3D1");
    expect(affiliateUrl("javascript:alert(1)", null)).toBeNull();
  });
});
