import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { bestDiscount } from "./discount";

describe("bestDiscount", () => {
  it("yüzde ile gösterilen eski fiyat aynı kıyastan gelir", () => {
    assert.deepEqual(bestDiscount({ price: 15116, listPrice: 24000, refPrice: 15116 }), { pct: 37, from: 24000, kind: "liste" });
    assert.deepEqual(bestDiscount({ price: 10000, listPrice: 12000, refPrice: 20000 }), { pct: 50, from: 20000, kind: "gecmis" });
  });
  it("fiyatı düşmemiş, liste fiyatı da olmayan cilt indirimli sayılmaz", () => {
    assert.equal(bestDiscount({ price: 42438, listPrice: null, refPrice: 42438 }), null);
    assert.equal(bestDiscount({ price: null, listPrice: 24000, refPrice: 20000 }), null);
  });
  it("liste fiyatı istenmediğinde yalnızca geçmişe bakar", () => {
    assert.equal(bestDiscount({ price: 15116, listPrice: 24000, refPrice: 15200 }, { list: false }), null);
  });
});
