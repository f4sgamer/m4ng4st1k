import { describe, expect, it } from "vitest";
import { buildAdsTxt, normalizeAdSlot, normalizeAdsenseClient } from "./ads";

describe("Google AdSense yardımcıları", () => {
  it("yayıncı kimliğini doğrular ve ca-pub önekini tamamlar", () => {
    expect(normalizeAdsenseClient("ca-pub-1234567890123456")).toBe("ca-pub-1234567890123456");
    expect(normalizeAdsenseClient("pub-1234567890123456")).toBe("ca-pub-1234567890123456");
    expect(normalizeAdsenseClient("invalid")).toBeNull();
  });

  it("slot kimliğini doğrular", () => {
    expect(normalizeAdSlot("1234567890")).toBe("1234567890");
    expect(normalizeAdSlot("123")).toBeNull();
    expect(normalizeAdSlot("abc12345")).toBeNull();
  });

  it("ads.txt içeriğini otomatik oluşturur", () => {
    expect(buildAdsTxt({ adsenseClient: "ca-pub-1234567890123456", adsTxtExtra: null })).toBe(
      "google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n",
    );
    expect(buildAdsTxt({ adsenseClient: null, adsTxtExtra: null })).toBe("");
  });
});
