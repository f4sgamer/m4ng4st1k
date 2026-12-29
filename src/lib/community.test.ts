import { describe, expect, it } from "vitest";
import {
  cleanRating, cleanSpoiler, cleanText, findLinks, isReportReason, moderate, overallRating, spoilerHidden, spoilerLabel, timeAgo,
} from "./community-shared";
import { cleanYear, emptyYear, yearPersona } from "./year-summary";

describe("cleanText", () => {
  it("kontrol karakterlerini atar, boş satırları sıkıştırır, kırpar", () => {
    expect(cleanText("  merhaba​\r\n\r\n\r\n\r\ndünya \t\n", 100)).toBe("merhaba\n\ndünya");
    expect(cleanText("abcdef", 3)).toBe("abc");
    expect(cleanText(42, 10)).toBe("");
  });
});

describe("puanlar", () => {
  it("yalnızca 1–5 tamsayı kabul eder", () => {
    expect(cleanRating("5")).toBe(5);
    expect(cleanRating(1)).toBe(1);
    expect(cleanRating("0")).toBeNull();
    expect(cleanRating("6")).toBeNull();
    expect(cleanRating("3.5")).toBeNull();
    expect(cleanRating("")).toBeNull();
    expect(cleanRating(null)).toBeNull();
  });
  it("genel puan verilen eksenlerin ortalamasıdır", () => {
    expect(overallRating({ rTranslation: 5, rPrint: 4, rCover: null, rValue: null })).toBe(4.5);
    expect(overallRating({ rTranslation: 3, rPrint: 4, rCover: 4, rValue: 4 })).toBe(3.8);
    expect(overallRating({ rTranslation: null })).toBeNull();
  });
});

describe("içerik denetimi", () => {
  it("normal mesajlara izin verir (masum 'manga okumak' dahil)", () => {
    expect(moderate("Çeviri çok akıcıydı, kâğıt da kalın. Manga okumak bu baskıyla keyifli!")).toBeNull();
    expect(moderate("Fiyatı için https://www.kitapyurdu.com/ bakabilirsin")).toBeNull();
    expect(moderate("Götürü fiyatla aldım, sikke koleksiyonu gibi saklıyorum")).toBeNull();
  });
  it("korsan bağlantıları engeller", () => {
    expect(moderate("buradan oku: https://mangadenizi.net/berserk")).toBe("piracy");
    expect(moderate("www.manga-oku.xyz da var")).toBe("piracy");
    expect(moderate("asurascans.com 'da çıktı")).toBe("piracy");
    expect(moderate("pdf indir linki atayım mı")).toBe("piracy");
  });
  it("küfür, fazla bağlantı ve büyük harf seli", () => {
    expect(moderate("bu çeviri siktir et ne biçim")).toBe("profanity");
    expect(moderate("fiyatlar yine uçmuş aq")).toBeNull();
    expect(moderate("kargo gelmedi amk")).toBeNull();
    expect(moderate("ab.com bc.com cd.com de.com")).toBe("links");
    expect(moderate("BU ÇEVİRİ BERBAT OLMUŞ HERKES BİLSİN BUNU")).toBe("shouting");
    expect(moderate("   ")).toBe("empty");
  });
  it("bağlantıları bulur", () => {
    expect(findLinks("bak https://a.com/x ve www.b.org")).toEqual(["https://a.com/x", "www.b.org"]);
  });
});

describe("spoiler kalkanı", () => {
  it("okuma ilerlemesine göre gizler", () => {
    expect(spoilerHidden(null, 0)).toBe(false);
    expect(spoilerHidden(5, 4)).toBe(true);
    expect(spoilerHidden(5, 5)).toBe(false);
    expect(spoilerHidden(0, 99)).toBe(true);
    expect(spoilerHidden(5, 0, true)).toBe(false);
  });
  it("form değerini temizler ve etiketler", () => {
    expect(cleanSpoiler("")).toBeNull();
    expect(cleanSpoiler("genel")).toBe(0);
    expect(cleanSpoiler("7")).toBe(7);
    expect(cleanSpoiler("-1")).toBeNull();
    expect(spoilerLabel(7)).toBe("7. cilde kadar spoiler");
    expect(spoilerLabel(0)).toBe("Spoiler içerir");
    expect(spoilerLabel(null)).toBeNull();
  });
});

describe("yardımcılar", () => {
  it("şikâyet nedenleri", () => {
    expect(isReportReason("spoiler")).toBe(true);
    expect(isReportReason("baska")).toBe(false);
  });
  it("göreli zaman", () => {
    const now = new Date("2026-12-07T12:00:00Z");
    expect(timeAgo("2026-12-07T11:59:50Z", now)).toBe("az önce");
    expect(timeAgo("2026-12-07T09:00:00Z", now)).toBe("3 saat önce");
    expect(timeAgo("2026-12-06T12:00:00Z", now)).toBe("dün");
  });
  it("yıl doğrulama", () => {
    const now = new Date("2026-12-07T12:00:00Z");
    expect(cleanYear("2025", now)).toBe(2025);
    expect(cleanYear("2030", now)).toBe(2026);
    expect(cleanYear("abc", now)).toBe(2026);
    expect(cleanYear(undefined, now)).toBe(2026);
  });
  it("yıllık kişilik etiketi", () => {
    expect(yearPersona(emptyYear(2026)).title).toBe("Sessiz Yıl");
    expect(yearPersona({ ...emptyYear(2026), added: 60, series: 10 }).title).toBe("Raf Canavarı");
    expect(yearPersona({ ...emptyYear(2026), added: 10, series: 3, completedSeries: ["A", "B"] }).title).toBe("Seri Bitirici");
    expect(yearPersona({ ...emptyYear(2026), added: 10, series: 4, readOfAdded: 9 }).title).toBe("Biriktirmeyen Okur");
  });
});
