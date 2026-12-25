import { describe, expect, it } from "vitest";
import { completeSeries } from "./complete";
import { filterUrl, parseFilters } from "./filters";
import { dailySeries, lowest, priceLog, storeTrend } from "./history";

const DAY = 86_400_000;

describe("filtreler", () => {
  it("geçersiz girdileri atar", () => {
    const f = parseFilters({ tur: ["seinen", "a'; DROP"], min: "300", max: "100", sirala: "__proto__", sayfa: "-1", stok: "1" });
    expect(f).toMatchObject({ tur: ["seinen"], min: 100, max: 300, sort: "populer", page: 1, stok: true });
  });
  it("adres gidiş dönüş", () => {
    const f = parseFilters({ q: "naruto", yayinevi: ["a", "b"], max: "200", bitti: "1", dip: "1", yenistok: "1", sirala: "kargolu" });
    const u = new URL(filterUrl(f, { page: 2 }), "http://x");
    expect(u.searchParams.getAll("yayinevi")).toEqual(["a", "b"]);
    expect(u.searchParams.get("dip")).toBe("1");
    expect(u.searchParams.get("yenistok")).toBe("1");
    expect(u.searchParams.get("sirala")).toBe("kargolu");
    expect(u.searchParams.get("sayfa")).toBe("2");
    expect(filterUrl(parseFilters({}))).toBe("/ara");
  });
});

describe("fiyat geçmişi", () => {
  const now = 100 * DAY;
  const p = (listingId: number, storeId: number, day: number, price: number, inStock = true) => ({ listingId, storeId, price, inStock, at: day * DAY });
  it("son fiyatı taşır, stoksuz günü boş bırakır, en düşük ilanı alır", () => {
    const r = dailySeries([p(1, 1, 90, 200), p(2, 1, 95, 180), p(1, 1, 98, 100), p(3, 2, 97, 150), p(3, 2, 99, 150, false)], 30, now);
    const at = (d: number) => r.find((x) => x.t === d * DAY)!;
    expect(at(92).s1).toBe(200);
    expect(at(96).s1).toBe(180);
    expect(at(98).s1).toBe(100);
    expect(at(98).s2).toBe(150);
    expect(at(100).s2).toBeNull();
    expect(lowest(r)).toEqual({ price: 100, t: 98 * DAY, storeIds: [1] });
  });
  it("mağaza eğilimi: dönem başına göre fark, stoksuz günler atlanır", () => {
    const rows = [
      { t: 1, s1: 200, s2: null, s3: 100, s4: 90 },
      { t: 2, s1: 220, s2: 150, s3: 80, s4: 90 },
      { t: 3, s1: 170, s2: 150, s3: 100, s4: null },
    ];
    expect(storeTrend(rows, 1)).toEqual({ id: 1, price: 170, last: 170, diff: -30, moved: true });
    expect(storeTrend(rows, 2)).toEqual({ id: 2, price: 150, last: 150, diff: 0, moved: false });
    // Oynayıp eski fiyatına dönen mağaza "değişmedi" sayılmaz.
    expect(storeTrend(rows, 3)).toMatchObject({ diff: 0, moved: true });
    expect(storeTrend(rows, 4)).toMatchObject({ price: null, last: 90, moved: false });
    expect(storeTrend(rows, 9)).toEqual({ id: 9, price: null, last: null, diff: 0, moved: false });
  });
  it("en düşük fiyatı aynı gün paylaşan mağazaların hepsi döner", () =>
    expect(lowest([{ t: 1, s1: 90, s2: 90 }, { t: 2, s1: 90, s2: 95 }])).toEqual({ price: 90, t: 1, storeIds: [1, 2] }));
  it("pencere öncesi kayıt ilk güne taşınır", () => expect(dailySeries([p(1, 1, 10, 50)], 30, now)).toHaveLength(30));
  it("boş", () => expect(dailySeries([], 30, now)).toEqual([]));
  it("tablo: yalnızca değişen günler, en yeni üstte, en ucuz işaretli", () => {
    const rows = [
      { t: 1, s1: 200, s2: 150 },
      { t: 2, s1: 200, s2: 150 },
      { t: 3, s1: 120, s2: 150 },
      { t: 4, s1: 120, s2: null },
    ];
    const log = priceLog(rows, [1, 2]);
    expect(log.map((e) => e.t)).toEqual([4, 3, 1]);
    expect(log[2]).toMatchObject({ first: true, min: 150, cheapest: [2] });
    expect(log[1].cells[0]).toEqual({ id: 1, price: 120, prev: 200, changed: true });
    expect(log[1].cells[1].changed).toBe(false);
    expect(log[0]).toMatchObject({ min: 120, cheapest: [1] });
    expect(log[0].cells[1]).toMatchObject({ price: null, prev: 150, changed: true });
    // Seçili mağazada değişim yoksa gün listelenmez.
    expect(priceLog(rows, [2]).map((e) => e.t)).toEqual([4, 1]);
  });
});

describe("seri tamamlama", () => {
  const o = (volumeId: number, storeId: number, price: number, fee: number | null = null, freeThreshold: number | null = null) =>
    ({ listingId: volumeId * 10 + storeId, volumeId, storeId, store: `M${storeId}`, price, fee, freeThreshold });
  it("her cildi en ucuz mağazadan seçer, eksikleri bildirir", () => {
    const { best, single } = completeSeries([1, 2, 3], [o(1, 1, 100), o(1, 2, 90), o(2, 1, 80), o(2, 2, 95)]);
    expect(best.subtotal).toBe(170);
    expect(best.missing).toEqual([3]);
    expect(best.total).toBeNull();
    expect(single).toMatchObject({ subtotal: 180 });
  });
  it("kargo eşiği sepet toplamına göre", () => {
    expect(completeSeries([1, 2], [o(1, 1, 100, 30, 150), o(2, 1, 100, 30, 150)]).best.total).toBe(200);
    expect(completeSeries([1], [o(1, 1, 100, 30, 150)]).best.total).toBe(130);
  });
  it("kargo dahil optimizasyon birden çok kargoyu birleştirerek tasarruf sağlar", () => {
    // Tekil en ucuz: cilt 1 → M1 (150 + 50 kargo = 200), cilt 2 → M2 (150 + 50 kargo = 200) → toplam 400.
    // Optimal: ikisi de M1'den (150 + 160 = 310, eşik 300 aşıldığı için kargo bedava) → toplam 310 (90 tasarruf).
    const res = completeSeries([1, 2], [
      o(1, 1, 15000, 5000, 30000), o(1, 2, 16500, 5000, 30000),
      o(2, 1, 16000, 5000, 30000), o(2, 2, 15000, 5000, 30000),
    ]);
    expect(res.best.total).toBe(40000);
    expect(res.optimal.total).toBe(31000);
    expect(res.shippingSaving).toBe(9000);
    expect(res.optimal.baskets).toHaveLength(1);
  });
  it("boş seçim", () => expect(completeSeries([], [o(1, 1, 100)]).best.subtotal).toBe(0));
});
