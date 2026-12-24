import { describe, expect, it } from "vitest";
import { parseOp } from "./mine";
import { buildPersonalShelves, hasStatus, toPersonalItem, type PersonalShelfRow } from "./shelf";
import { badgeStates, collectorLevel, goalPace, nextBadge, type ShelfInsights } from "./shelf-badges";
import { DEFAULT_SHELF_PREFS, MAX_PINNED, sanitizeShelfPrefs } from "./shelf-prefs";

const row = (id: number, title: string, extra: Partial<PersonalShelfRow> = {}): PersonalShelfRow => ({
  id, slug: `s-${id}`, title, author: null, publisher: "Yayınevi A", publisherSlug: "a", shelf: "Shonen", description: null, completed: false,
  volumes: 3, first: "x", coverUrl: null, tone: null, minPrice: null, searchText: title.toLowerCase(),
  hasNote: false, rating: null, readCount: 0, totalVolumes: 5, addedAt: null, ...extra,
});

const empty: ShelfInsights = {
  owned: 0, read: 0, series: 0, completeSeries: 0, notes: 0, ratings: 0, genres: 0, publishers: 0, followers: 0,
  isPublic: false, addedThisYear: 0, addedThisMonth: 0, monthly: [], reviews: 0, helpful: 0, posts: 0, founder: 0,
};

describe("raf tercihleri", () => {
  it("bozuk veriyi varsayılana çeker", () => {
    expect(sanitizeShelfPrefs(null)).toEqual(DEFAULT_SHELF_PREFS);
    expect(sanitizeShelfPrefs({ theme: "yok", sort: "__proto__", goal: -5 })).toEqual(DEFAULT_SHELF_PREFS);
  });
  it("metni temizler, vitrini sınırlar", () => {
    const p = sanitizeShelfPrefs({ theme: "gece", title: "  <b>Benim</b>\n rafım ", pinned: [1, 1, 2, 3, 4, 5, 6, 7, -1, "8"], goal: 99999 });
    expect(p.theme).toBe("gece");
    expect(p.title).toBe("b Benim /b rafım");
    expect(p.pinned).toEqual([1, 2, 3, 4, 5, 6]);
    expect(p.pinned.length).toBe(MAX_PINNED);
    expect(p.goal).toBe(5000);
  });
});

describe("kişisel raf dizilişi", () => {
  const rows = [
    row(1, "Zeta", { volumes: 5, totalVolumes: 5, rating: 3, addedAt: Date.now() }),
    row(2, "Alfa", { volumes: 1, shelf: "Seinen", publisher: "Yayınevi B", rating: 5, addedAt: 1 }),
    row(3, "Beta", { volumes: 9, readCount: 9 }),
  ];
  it("türe göre gruplar, alfabetik sıralar, tam seriyi ve yeni ekleneni işaretler", () => {
    const sh = buildPersonalShelves(rows);
    expect(sh.map((s) => s.name)).toEqual(["Shonen", "Seinen"]);
    expect(sh[0].items.map((i) => i.name)).toEqual(["Beta", "Zeta"]);
    expect(sh[0].items[1].complete).toBe(true);
    expect(sh[0].items[1].fresh).toBe(true);
    expect(sh[1].items[0].fresh).toBe(false);
  });
  it("tek raf ve farklı sıralamalar", () => {
    const one = buildPersonalShelves(rows, { group: "tek", sort: "cilt" });
    expect(one).toHaveLength(1);
    expect(one[0].items.map((i) => i.id)).toEqual([3, 1, 2]);
    expect(buildPersonalShelves(rows, { group: "tek", sort: "puan" })[0].items[0].id).toBe(2);
    expect(buildPersonalShelves(rows, { group: "tek", sort: "yeni" })[0].items[0].id).toBe(1);
    expect(buildPersonalShelves(rows, { group: "tek", sort: "okuma" })[0].items[0].id).toBe(3);
    expect(buildPersonalShelves(rows, { group: "yayinevi" }).map((s) => s.name)).toEqual(["Yayınevi A", "Yayınevi B"]);
    expect(buildPersonalShelves([], { group: "tek" })).toEqual([]);
  });
});

describe("rozetler ve seviye", () => {
  it("boş rafta rozet yok, ilk hedef ilk cilt", () => {
    const st = badgeStates(empty);
    expect(st.every((b) => !b.unlocked)).toBe(true);
    expect(nextBadge(st)?.id).toBe("ilk-cilt");
    expect(collectorLevel(empty)).toMatchObject({ level: 1, xp: 0, pct: 0 });
  });
  it("eşikler aşılınca rozet açılır, seviye yükselir", () => {
    const s = { ...empty, owned: 52, series: 6, completeSeries: 1, isPublic: true };
    const ids = badgeStates(s).filter((b) => b.unlocked).map((b) => b.id);
    expect(ids).toEqual(expect.arrayContaining(["ilk-cilt", "on-cilt", "elli-cilt", "bes-seri", "tam-seri", "vitrin"]));
    expect(ids).not.toContain("yuz-cilt");
    const lvl = collectorLevel(s);
    expect(lvl.level).toBeGreaterThan(2);
    expect(lvl.pct).toBeGreaterThanOrEqual(0);
    expect(lvl.pct).toBeLessThanOrEqual(100);
  });
  it("yıllık hedef temposu", () => {
    const mid = new Date(Date.UTC(2026, 6, 2));
    const p = goalPace(100, 60, mid);
    expect(p.expected).toBeGreaterThan(45);
    expect(p.expected).toBeLessThan(55);
    expect(p.ahead).toBeGreaterThan(0);
  });
});

describe("seri ekleme işlemi", () => {
  it("geçerli istekleri kabul eder", () => {
    expect(parseOp({ op: "ownSeries", slug: "berserk", upTo: 3 })).toEqual({ op: "ownSeries", slug: "berserk", upTo: 3 });
    expect(parseOp({ op: "ownSeries", slug: "berserk", upTo: null })).toEqual({ op: "ownSeries", slug: "berserk", upTo: null });
  });
  it("hatalı istekleri reddeder", () => {
    expect(parseOp({ op: "ownSeries", slug: "../x", upTo: 1 })).toBeNull();
    expect(parseOp({ op: "ownSeries", slug: "berserk", upTo: 0 })).toBeNull();
    expect(parseOp({ op: "ownSeries", slug: "berserk", upTo: 1.5 })).toBeNull();
  });
});

describe("kitaplık süzgeçleri ve toplu işlemler", () => {
  const st = (extra: Partial<PersonalShelfRow>) => toPersonalItem(row(1, "A", extra));
  it("okuma durumunu ayırır", () => {
    expect(hasStatus(st({ readCount: 0 }), "baslanmadi")).toBe(true);
    expect(hasStatus(st({ readCount: 1 }), "okunuyor")).toBe(true);
    expect(hasStatus(st({ readCount: 3 }), "okunuyor")).toBe(false);
    expect(hasStatus(st({ readCount: 3 }), "bitti")).toBe(true);
  });
  it("eksik ve tam seriyi ayırır", () => {
    expect(hasStatus(st({ volumes: 3, totalVolumes: 5 }), "eksik")).toBe(true);
    expect(hasStatus(st({ volumes: 5, totalVolumes: 5 }), "tam")).toBe(true);
    expect(hasStatus(st({ volumes: 5, totalVolumes: 5 }), "eksik")).toBe(false);
  });
  it("seri işlemlerini doğrular", () => {
    expect(parseOp({ op: "readSeries", seriesId: 4, upTo: 7 })).toEqual({ op: "readSeries", seriesId: 4, upTo: 7 });
    expect(parseOp({ op: "readSeries", seriesId: 4, upTo: null })).toEqual({ op: "readSeries", seriesId: 4, upTo: null });
    expect(parseOp({ op: "readSeries", seriesId: 4, upTo: -1 })).toEqual({ op: "readSeries", seriesId: 4, upTo: -1 });
    expect(parseOp({ op: "readSeries", seriesId: 4 })).toBeNull();
    expect(parseOp({ op: "readSeries", seriesId: 4, upTo: -2 })).toBeNull();
    expect(parseOp({ op: "rate", seriesId: 4, rating: 6 })).toBeNull();
    expect(parseOp({ op: "rate", seriesId: 4, rating: null })).toEqual({ op: "rate", seriesId: 4, rating: null });
    expect(parseOp({ op: "disownSeries", seriesId: "4" })).toBeNull();
    expect(parseOp({ op: "wishMissing", seriesId: 4 })).toEqual({ op: "wishMissing", seriesId: 4 });
  });
});
