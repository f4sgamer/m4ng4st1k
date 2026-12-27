import { describe, expect, it } from "vitest";
import type { SeriesVolume } from "@/lib/mine";
import { parsePaid, tapVolume } from "./SeriesSheet";

const v = (p: Partial<SeriesVolume> = {}) => ({ id: 1, number: 1, label: null, owned: false, read: false, wish: false, price: null, store: null, ...p }) as SeriesVolume;

it("ödenen tutar kuruşa çevrilir; boş alan siler, geçersiz yazım reddedilir", () => {
  expect([parsePaid("249,90"), parsePaid("250"), parsePaid(" 0.5 "), parsePaid("")]).toEqual([24990, 25000, 50, null]);
  for (const x of ["-5", "1.249,90", "abc", "1e5", "999999"]) expect(parsePaid(x)).toBeUndefined();
});

describe("tapVolume", () => {
  it("okundu işareti cildi rafa alır ve istek listesinden çıkarır", () => {
    expect(tapVolume(v({ wish: true }), "read")).toMatchObject({ owned: true, read: true, wish: false });
  });
  it("okundu işaretini kaldırınca cilt rafta kalır", () => {
    expect(tapVolume(v({ owned: true, read: true }), "read")).toMatchObject({ owned: true, read: false });
  });
  it("raftan çıkarınca okundu işareti de gider", () => {
    expect(tapVolume(v({ owned: true, read: true }), "own")).toMatchObject({ owned: false, read: false });
  });
  it("raftaki cilt istek listesine eklenmez", () => {
    const own = v({ owned: true });
    expect(tapVolume(own, "wish")).toBe(own);
    expect(tapVolume(v(), "wish").wish).toBe(true);
  });
});
