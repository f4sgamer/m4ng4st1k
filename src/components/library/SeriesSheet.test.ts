import { describe, expect, it } from "vitest";
import type { SeriesVolume } from "@/lib/mine";
import { tapVolume } from "./SeriesSheet";

const v = (p: Partial<SeriesVolume> = {}) => ({ id: 1, number: 1, label: null, owned: false, read: false, wish: false, price: null, store: null, ...p }) as SeriesVolume;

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
