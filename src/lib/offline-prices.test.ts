import { describe, expect, it } from "vitest";
import { buildPricePack, findInPack, type PackRow } from "./offline-prices";

const offer = (store: string, price: number, inStock = true, extra: Partial<PackRow["offers"][number]> = {}) => ({
  store, price, inStock, listingShipping: null, storeShipping: 30, freeThreshold: 200, ...extra,
});

const rows: PackRow[] = [
  {
    id: 1, slug: "naruto-1", series: "Naruto", number: 1, label: null, publisher: "Gerekli Şeyler", isbn: "9786050000001",
    altIsbns: ["9786050000099"],
    offers: [offer("B Mağaza", 120), offer("A Mağaza", 100), offer("C Mağaza", 90, false)],
  },
  { id: 2, slug: "bleach-1", series: "Bleach", number: 1, label: "Özel", publisher: "Kurukafa", isbn: null, altIsbns: ["9786050000002"], offers: [offer("C Mağaza", 95, false)] },
];

describe("çevrimdışı fiyat paketi", () => {
  const pack = buildPricePack(rows, new Date("2026-12-09T10:00:00Z"));

  it("yalnızca stoktaki teklifleri ucuzdan pahalıya sıralar ve mağaza adlarını tekilleştirir", () => {
    const hit = findInPack(pack, "9786050000001");
    expect(hit?.offers).toEqual([
      { store: "A Mağaza", price: 100, shipping: 30 },
      { store: "B Mağaza", price: 120, shipping: 30 },
    ]);
    expect(pack.stores).toEqual(["A Mağaza", "B Mağaza"]);
    expect(pack.at).toBe("2026-12-09T10:00:00.000Z");
  });

  it("mağaza ilanındaki alternatif ISBN ile de bulur", () => {
    expect(findInPack(pack, "9786050000099")?.slug).toBe("naruto-1");
    const b = findInPack(pack, "9786050000002");
    expect(b).toMatchObject({ slug: "bleach-1", label: "Özel", offers: [] });
  });

  it("listede olmayan ISBN için null döner", () => {
    expect(findInPack(pack, "9780000000000")).toBeNull();
  });
});
