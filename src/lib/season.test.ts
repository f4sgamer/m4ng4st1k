import { describe, expect, it } from "vitest";
import { autoSeason, DEFAULT_SEASON, describeSeason, resolveSeason, seasonAllowed, upcomingSeasons } from "./season";

describe("mevsim takvimi", () => {
  it.each([
    ["2026-12-14", null], ["2026-12-15", "yilbasi"], ["2027-01-03", "yilbasi"], ["2027-01-04", "kis"],
    // Diyanet 2027: Ramazan 8 Şubat, Ramazan Bayramı 9–11 Mart, Kurban Bayramı 16–19 Mayıs
    ["2027-02-07", "kis"], ["2027-02-08", "ramazan"], ["2027-03-08", "ramazan"], ["2027-03-09", "bayram"],
    ["2027-03-11", "bayram"], ["2027-03-12", null], ["2027-03-20", "sakura"], ["2027-05-15", null],
    ["2027-05-16", "bayram"], ["2027-05-19", "bayram"], ["2027-05-20", null], ["2027-10-31", "cadilar"], ["2027-11-01", null],
    ["2030-12-30", "ramazan"], ["2030-12-31", "yilbasi"],
  ])("%s → %s", (d, k) => expect(autoSeason(d)).toBe(k));

  it("kapatılan özel günün yerine mevsim gelir", () => expect(autoSeason("2027-02-10", ["ramazan"])).toBe("kis"));

  it("elle seçim, kapatma ve bitiş tarihi", () => {
    const s = { ...DEFAULT_SEASON, mode: "sakura" as const, until: "2027-07-10" };
    expect(resolveSeason(s, "2027-07-10")?.key).toBe("sakura");
    expect(resolveSeason(s, "2027-07-11")).toBeNull();
    expect(resolveSeason({ ...DEFAULT_SEASON, mode: "off" }, "2026-12-31")).toBeNull();
    expect(resolveSeason({ ...DEFAULT_SEASON, effects: false }, "2026-12-31")?.piece).toBeNull();
  });

  it("yılın ilk günlerinde konfeti ve yeni yıl mesajı", () => {
    expect(describeSeason("yilbasi", "2027-01-01")).toMatchObject({ piece: "konfeti", message: "Mutlu yıllar! Hoş geldin 2027" });
    expect(describeSeason("yilbasi", "2026-12-31").piece).toBe("yilbasi");
  });

  it("dönem listesi", () => expect(upcomingSeasons("2026-12-27")[0]).toEqual({ key: "yilbasi", start: "2026-12-27", end: "2027-01-03" }));

  it("işlem sayfalarında süs yok", () => {
    expect(["/", "/manga/berserk-1", "/takvim"].every(seasonAllowed)).toBe(true);
    expect(["/yonetim/tema", "/sohbet", "/ikinci-el/ilan-ver", "/giris"].some(seasonAllowed)).toBe(false);
  });
});
