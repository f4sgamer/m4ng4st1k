import { describe, expect, it } from "vitest";
import { cleanIsbn13, fold, fuzzyScore, searchTokens, seriesMatchScore, slugify } from "./text";
import { affiliateUrl, compareOffers, discountPct, shippingFor } from "./pricing";
import { parseOp } from "./mine";

describe("metin", () => {
  it("Türkçe karakterleri sadeleştirir", () => {
    expect(fold("ÇİZGİ Işık Ğüş")).toBe("cizgi isik gus");
    expect(fold("INUYASHA")).toBe(fold("ınuyasha"));
    expect(slugify("Akıl Çelen")).toBe("akil-celen");
  });
  it("arama dolgu kelimelerini atar", () => {
    expect(searchTokens("Berserk 1. Cilt")).toEqual(["berserk", "1"]);
  });
  it("yazım hatası benzerliğini ölçer", () => {
    expect(fuzzyScore("bersek", "Berserk")).toBeGreaterThan(0.6);
    expect(fuzzyScore("bersek", "E. K.")).toBeLessThan(0.4);
    expect(fuzzyScore("jujitsu kaysen", "Jujutsu Kaisen")).toBeGreaterThan(0.55);
    expect(fuzzyScore("naruto", "Berserk")).toBeLessThan(0.3);
  });
  it("yazım hatasında başlık eşleşmesi yazar eşleşmesinin önüne geçer", () => {
    // "Bekir Sert" yazar adı "bersek" ile Berserk başlığından daha çok bigram paylaşır.
    const berserk = seriesMatchScore("bersek", "Berserk", [], "Kentaro Miura");
    const barclay = seriesMatchScore("bersek", "Mr. Barclay", [], "Bekir Sert");
    expect(berserk).toBeGreaterThan(barclay);
    expect(seriesMatchScore("kentaro miura", "Berserk", [], "Kentaro Miura")).toBeGreaterThan(0.8);
  });
  it("ISBN-13 doğrular", () => {
    expect(cleanIsbn13("978-605-5686-39-0")).toBe("9786055686390");
    expect(cleanIsbn13("9786055686391")).toBeNull();
    expect(cleanIsbn13("12345")).toBeNull();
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

describe("kullanıcı işlemleri", () => {
  it("okudum, istek listesi ve stok alarmını ayrıştırır", () => {
    expect(parseOp({ op: "read", volumeId: 5, on: true })).toEqual({ op: "read", volumeId: 5, on: true });
    expect(parseOp({ op: "wish", volumeId: 5, on: false })).toEqual({ op: "wish", volumeId: 5, on: false });
    expect(parseOp({ op: "alert", volumeId: 5, kind: "stock" })).toEqual({ op: "alert", volumeId: 5, target: 0, kind: "stock" });
    expect(parseOp({ op: "alert", volumeId: 5, target: 15000 })).toEqual({ op: "alert", volumeId: 5, target: 15000 });
    expect(parseOp({ op: "alert", volumeId: 5, target: null })).toEqual({ op: "alert", volumeId: 5, target: null });
  });
});
