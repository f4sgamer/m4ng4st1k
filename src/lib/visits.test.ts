import { describe, expect, it } from "vitest";
import { cleanPath, cleanReferrer, deviceOf, isBot, istanbulDay, visitorId } from "./visits";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";

describe("ziyaret takibi yardımcıları", () => {
  it("botları ayıklar", () => {
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).toBe(true);
    expect(isBot("curl/8.0")).toBe(true);
    expect(isBot(null)).toBe(true);
    expect(isBot(CHROME)).toBe(false);
  });

  it("cihaz türünü bulur", () => {
    expect(deviceOf(IPHONE)).toBe("mobile");
    expect(deviceOf(CHROME)).toBe("desktop");
    expect(deviceOf("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)")).toBe("tablet");
  });

  it("yolu temizler", () => {
    expect(cleanPath("/manga/berserk?x=1#a")).toBe("/manga/berserk");
    expect(cleanPath("/seri/")).toBe("/seri");
    expect(cleanPath("/")).toBe("/");
    expect(cleanPath("/yonetim/trafik")).toBeNull();
    expect(cleanPath("/api/ziyaret")).toBeNull();
    expect(cleanPath("//evil.com")).toBeNull();
    expect(cleanPath("https://x.com")).toBeNull();
  });

  it("yalnızca dış kaynak alan adını tutar", () => {
    expect(cleanReferrer("https://www.google.com/search?q=manga", "mangastik.com")).toBe("google.com");
    expect(cleanReferrer("https://mangastik.com/seri", "www.mangastik.com")).toBeNull();
    expect(cleanReferrer("javascript:alert(1)", "mangastik.com")).toBeNull();
    expect(cleanReferrer("", "mangastik.com")).toBeNull();
  });

  it("günlük kimlik gün değişince değişir", () => {
    const a = visitorId("1.2.3.4", CHROME, "2026-12-12", "s");
    expect(a).toHaveLength(16);
    expect(visitorId("1.2.3.4", CHROME, "2026-12-12", "s")).toBe(a);
    expect(visitorId("1.2.3.4", CHROME, "2026-12-13", "s")).not.toBe(a);
  });

  it("İstanbul gününü hesaplar", () => {
    expect(istanbulDay(new Date("2026-12-12T22:30:00Z"))).toBe("2026-12-13");
  });
});
