import { describe, expect, it } from "vitest";
import { applyFilters, askFromFilters, buildRails, filterQuery, genreOptions, genreTiles, isBrowsing, NO_FILTER, PAGE, parseFilters, type DiscoverSeries } from "./discover";

const s = (id: number, o: Partial<DiscoverSeries> = {}): DiscoverSeries => ({
  id, slug: `s${id}`, title: `Seri ${id}`, publisher: "Yayın", author: null, volumes: 3, inStockCount: 3, totalCost: 60_000,
  avgPrice: 20_000, coverUrl: `/kapak/${id}.webp`, completed: false, genres: ["Aksiyon"], popularity: 100 - id, latestAt: "2026-01-01", ...o,
});
const cat = [
  s(1, { title: "Berserk", genres: ["Aksiyon", "Korku"], volumes: 20, totalCost: 400_000 }),
  s(2, { title: "Uzumaki", genres: ["Korku"], volumes: 1, inStockCount: 1, completed: true, totalCost: 30_000 }),
  s(3, { title: "Çılgın Aşk", genres: ["Günlük Yaşam"], completed: true, latestAt: "2026-12-01" }),
];
const ids = (f: Partial<typeof NO_FILTER>) => applyFilters(cat, { ...NO_FILTER, ...f }).map((x) => x.id);

describe("keşfet filtreleri", () => {
  it("adres çubuğuna yazılıp aynen geri okunur", () => {
    const f = { ...NO_FILTER, q: "çılgın aşk", genres: ["korku", "gunluk-yasam"], budget: 1000, length: "kisa", status: "bitmis", sort: "ucuz", shown: 48, chat: true } as const;
    expect(parseFilters(new URLSearchParams(filterQuery({ ...f, genres: [...f.genres] })))).toEqual(f);
    expect(filterQuery(NO_FILTER)).toBe("");
  });
  it("sonuçsuz süzgeci asistana cümle olarak aktarır", () => {
    expect(askFromFilters({ ...NO_FILTER, q: "berserk gibi", budget: 500 }, [])).toBe("“berserk gibi” arıyorum (takımı en fazla 500 TL). Buna uyan mangalar önerir misin?");
    expect(askFromFilters({ ...NO_FILTER, status: "bitmis", length: "tek" }, ["Korku"])).toContain("türü Korku, tek cilt, tamamlanmış");
  });
  it("geçersiz parametreleri yok sayar", () => {
    const f = parseFilters(new URLSearchParams("butce=7&durum=x&uzunluk=y&sirala=z&adet=-3"));
    expect(f).toEqual({ ...NO_FILTER, shown: PAGE });
    expect(isBrowsing(f)).toBe(true);
  });
  it("tür, bütçe, uzunluk ve durumu birlikte uygular", () => {
    expect(ids({ genres: ["korku"] })).toEqual([1, 2]);
    expect(ids({ genres: ["korku", "aksiyon"] })).toEqual([1]);
    expect(ids({ genres: ["gunluk-yasam"] })).toEqual([3]);
    expect(ids({ budget: 500 })).toEqual([2]);
    expect(applyFilters([s(9, { inStockCount: 2 })], { ...NO_FILTER, budget: 1000 })).toEqual([]);
    expect(ids({ length: "uzun" })).toEqual([1]);
    expect(ids({ length: "tek", status: "suren" })).toEqual([]);
    expect(ids({ sort: "yeni" })[0]).toBe(3);
  });
  it("Türkçe karaktersiz ve yazım hatalı aramayı bulur", () => {
    expect(ids({ q: "cilgin ask" })).toEqual([3]);
    expect(ids({ q: "bersek" })).toEqual([1]);
    expect(ids({ q: "qqqq" })).toEqual([]);
  });
});

describe("keşfet seçkileri", () => {
  it("tür kutuları farklı kapak kullanır", () => {
    expect(genreOptions(cat)[0]).toMatchObject({ slug: "korku", n: 2 });
    const covers = genreTiles(cat, 2).map((t) => t.coverUrl);
    expect(new Set(covers).size).toBe(2);
  });
  it("bir seri iki rafta görünmez, bütçe rafında yalnızca tam takım vardır", () => {
    const many = Array.from({ length: 40 }, (_, i) => s(i + 1, { completed: i % 3 === 0, volumes: i % 4 === 0 ? 14 : 3, inStockCount: 3 }));
    const rails = buildRails(many, 6);
    const all = rails.flatMap((r) => r.items.map((x) => x.id));
    expect(rails.length).toBeGreaterThan(2);
    expect(new Set(all).size).toBe(all.length);
    for (const x of rails.find((r) => r.id === "butce")!.items) expect(x.inStockCount).toBe(x.volumes);
  });
});
