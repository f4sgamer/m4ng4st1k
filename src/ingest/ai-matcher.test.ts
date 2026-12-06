import { describe, expect, it } from "vitest";
import {
  blocksNewSeries,
  cleanListingTitle,
  decideBuiltIn,
  detectNonManga,
  extractEditionTag,
  isSafeApiBaseUrl,
  maskApiKey,
  parseLlmDecisions,
  resolveActiveEngine,
  type AiSettingsData,
  type CatalogSeriesInfo,
  type CatalogVolumeInfo,
  type PendingListingInput,
} from "./ai-matcher";

const sampleSeries: CatalogSeriesInfo[] = [
  { id: 1, slug: "death-note", title: "Death Note", aliases: ["Ölüm Defteri"], publisherId: 10, author: "Tsugumi Ohba", shelf: "Gizem" },
  { id: 2, slug: "one-piece", title: "One Piece", aliases: [], publisherId: 10, author: "Eiichiro Oda", shelf: "Shonen" },
  { id: 3, slug: "uzumaki", title: "Uzumaki", aliases: [], publisherId: 20, author: "Junji Ito", shelf: "Korku" },
];

const sampleVolumes = new Map<number, CatalogVolumeInfo[]>([
  [1, [{ id: 101, seriesId: 1, number: 1, label: null, slug: "death-note-cilt-1", isbn: "9786051111111" }]],
  [2, [{ id: 201, seriesId: 2, number: 104, label: null, slug: "one-piece-cilt-104", isbn: null }]],
  [3, [{ id: 301, seriesId: 3, number: 0, label: null, slug: "uzumaki-tek-cilt", isbn: null }]],
]);

const makeInput = (over: Partial<PendingListingInput> = {}): PendingListingInput => ({
  id: 500,
  storeId: 3,
  storeName: "idefix",
  catalogOnly: true,
  title: "One Piece 104 - Wano Ülkesi",
  author: "Eiichiro Oda",
  publisherId: 10,
  publisherName: "Gerekli Şeyler",
  isbn: null,
  coverUrl: null,
  releaseDate: null,
  price: 18500,
  isPreorder: false,
  ...over,
});

const baseCtx = () => ({
  volumeByIsbn: new Map<string, number>([["9786051111111", 101]]),
  allSeries: sampleSeries,
  volumesBySeries: sampleVolumes,
  avgPriceByVolume: new Map<number, number>([[201, 18000]]),
  aniList: null,
});

const defaultOpts = { autoCreatePages: true, autoRejectNonManga: true, minConfidence: 0.78 };

describe("AI başlık temizleme ve manga dışı tespiti", () => {
  it("özel baskı etiketlerini ayıklar", () => {
    expect(extractEditionTag("Death Note 1 - Şömizli")).toEqual({ baseTitle: "Death Note 1", editionTag: "Şömizli" });
    expect(extractEditionTag("Berserk Deluxe 2 Sert Kapak")).toEqual({
      baseTitle: "Berserk 2",
      editionTag: "Sert Kapak · Deluxe",
    });
  });

  it("ön sipariş, köşeli parantez ve yayınevi eklerini temizler", () => {
    const r = cleanListingTitle("[Yeni] Ön Sipariş - SAKAMOTO DAYS 1 Gerekli Şeyler", "Gerekli Şeyler");
    expect(r.isPreorder).toBe(true);
    expect(r.cleaned).toBe("Sakamoto Days 1");
    expect(r.editionTag).toBeNull();
  });

  it("manga dışı ürünleri yakalar, ikili cilt ve gerçek mangaları korur", () => {
    expect(detectNonManga("Batman Öldüren Şaka", "JBC Yayıncılık")).not.toBeNull();
    expect(detectNonManga("Naruto Kutulu Manga Seti 1-10", "Gerekli Şeyler")).not.toBeNull();
    expect(detectNonManga("Jujutsu Kaisen 1-5 Cilt", "Gerekli Şeyler")).not.toBeNull();
    expect(detectNonManga("One Piece Kupa Bardak", "Gerekli Şeyler")).not.toBeNull();
    expect(detectNonManga("Chainsaw Man Artbook", "Gerekli Şeyler")).not.toBeNull();

    // Gerçek mangalar reddedilmemeli
    expect(detectNonManga("Dragon Ball 25-26. Cilt", "Gerekli Şeyler")).toBeNull();
    expect(detectNonManga("Old Boy 7-8. Cilt", "Athica")).toBeNull();
    expect(detectNonManga("Görevimiz Hijyen - Süper Kızlar Takımı 1", "Athica")).toBeNull();
    expect(detectNonManga("Yakuzanın Çocuk Bakım Rehberi 5", "Athica")).toBeNull();
  });
});

describe("AI yerleşik karar motoru (decideBuiltIn)", () => {
  it("ISBN ile kesin eşleştirir", () => {
    const d = decideBuiltIn(makeInput({ title: "Farklı Ad", isbn: "9786051111111" }), baseCtx(), defaultOpts);
    expect(d).toMatchObject({ kind: "match_volume", volumeId: 101, confidence: 1 });
  });

  it("alt başlıklı mevcut cildi otomatik eşleştirir", () => {
    const d = decideBuiltIn(makeInput({ title: "One Piece 104 - Wano Ülkesi Şogunu" }), baseCtx(), defaultOpts);
    expect(d).toMatchObject({ kind: "match_volume", volumeId: 201 });
  });

  it("mevcut seride olmayan yeni cilt için özel cilt sayfası açar", () => {
    const d = decideBuiltIn(makeInput({ title: "One Piece 105. Cilt" }), baseCtx(), defaultOpts);
    expect(d).toMatchObject({ kind: "create_volume", seriesId: 2, volumeNumber: 105 });
  });

  it("özel baskılar için ayrı seri/sayfa açar", () => {
    const d = decideBuiltIn(makeInput({ title: "Death Note 1 - Şömizli" }), baseCtx(), defaultOpts);
    expect(d).toMatchObject({ kind: "create_series", seriesTitle: "Death Note (Şömizli)", volumeNumber: 1, editionTag: "Şömizli" });
  });

  it("manga yayınevindeki yeni seri için otomatik özel sayfa açar", () => {
    const d = decideBuiltIn(makeInput({ title: "Sakamoto Days 1. Cilt", author: "Yuto Suzuki" }), baseCtx(), defaultOpts);
    expect(d).toMatchObject({ kind: "create_series", seriesTitle: "Sakamoto Days", volumeNumber: 1 });
  });

  it("karma yayınevinde AniList doğrulamasıyla yeni seri sayfası açar", () => {
    const d = decideBuiltIn(
      makeInput({ title: "Dandadan 1", publisherId: 99, publisherName: "İthaki Yayınları" }),
      {
        ...baseCtx(),
        aniList: { matched: true, aliases: ["Dandadan"], genres: ["Aksiyon", "Komedi"], jpStatus: "ongoing", jpVolumes: null },
      },
      defaultOpts,
    );
    expect(d).toMatchObject({ kind: "create_series", seriesTitle: "Dandadan", volumeNumber: 1, genres: ["Aksiyon", "Komedi"] });
  });

  it("manga dışı ürünleri otomatik gizler", () => {
    const d = decideBuiltIn(makeInput({ title: "Spider-Man: Eve Dönüş 1" }), baseCtx(), defaultOpts);
    expect(d.kind).toBe("reject");
  });

  it("aşırı fiyat sapması olan eşleşmede yanlış bağlama yapmaz", () => {
    const d = decideBuiltIn(makeInput({ title: "One Piece 104", price: 95000 }), baseCtx(), defaultOpts);
    expect(d.kind).toBe("skip");
  });
});

describe("Harici LLM JSON ayrıştırma ve güvenlik", () => {
  it("markdown kod bloğu içindeki JSON kararlarını doğrular ve sahte ID'leri eler", () => {
    const raw = `\`\`\`json
    {
      "decisions": [
        { "listingId": 10, "action": "match_volume", "volumeId": 101, "confidence": 0.95, "reason": "Aynı cilt" },
        { "listingId": 11, "action": "match_volume", "volumeId": 999999, "confidence": 0.99, "reason": "Uydurma ID" },
        { "listingId": 12, "action": "create_series", "seriesTitle": "Frieren", "aliases": ["Sousou no Frieren"], "volumeNumber": 1, "shelf": "Fantastik", "genres": ["Fantastik", "Macera"], "description": "Elf büyücü Frieren'in uzun yolculuğu.", "confidence": 0.94, "reason": "Yeni manga serisi" },
        { "listingId": 13, "action": "reject", "confidence": 0.97, "reason": "Roman, manga değil" }
      ]
    }
    \`\`\``;
    const map = parseLlmDecisions(raw, new Set([10, 11, 12, 13]), new Set([1, 2]), new Set([101]));
    expect(map.get(10)).toMatchObject({ kind: "match_volume", volumeId: 101 });
    expect(map.has(11)).toBe(false);
    expect(map.get(12)).toMatchObject({ kind: "create_series", seriesTitle: "Frieren", shelf: "Fantastik" });
    expect(map.get(13)).toMatchObject({ kind: "reject" });
  });

  it("API URL güvenliği ve anahtar maskeleme çalışır", () => {
    expect(isSafeApiBaseUrl("https://api.openai.com/v1")).toBe(true);
    expect(isSafeApiBaseUrl("http://localhost:11434/v1")).toBe(true);
    expect(isSafeApiBaseUrl("http://169.254.169.254/latest")).toBe(false);
    expect(isSafeApiBaseUrl("file:///etc/passwd")).toBe(false);
    expect(maskApiKey("AIzaSyABC1234567890XYZ")).toBe("AIza••••0XYZ");
    expect(maskApiKey(null)).toBeNull();
  });

  it("API anahtarı yokken otomatik olarak yerleşik AI motorunu seçer", () => {
    const cfg: AiSettingsData = {
      autoEnabled: true,
      autoCreatePages: true,
      autoRejectNonManga: true,
      provider: "auto",
      model: null,
      apiKey: null,
      apiBaseUrl: null,
      minConfidence: 0.78,
      batchLimit: 50,
      lastRunAt: null,
      lastRunSummary: null,
    };
    const prev = { g: process.env.GEMINI_API_KEY, o: process.env.OPENAI_API_KEY, a: process.env.AI_API_KEY };
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.AI_API_KEY;
    try {
      expect(resolveActiveEngine(cfg).engine).toBe("builtin");
      expect(resolveActiveEngine({ ...cfg, apiKey: "AIzaTestKey12345" }).engine).toBe("gemini");
      expect(resolveActiveEngine({ ...cfg, apiKey: "sk-proj-test12345" }).engine).toBe("openai");
    } finally {
      if (prev.g) process.env.GEMINI_API_KEY = prev.g;
      if (prev.o) process.env.OPENAI_API_KEY = prev.o;
      if (prev.a) process.env.AI_API_KEY = prev.a;
    }
  });
});

describe("karışık katalog mağazaları", () => {
  it("yayınevinin roman + manga karışık dükkânından otomatik yeni seri açılmaz", () => {
    expect(blocksNewSeries({ adapterKey: "destek-dukkan" })).toBe(true);
    expect(blocksNewSeries({ adapterKey: "kitapyurdu" })).toBe(false);
    expect(blocksNewSeries({ adapterKey: "marmara-cizgi" })).toBe(false);
    expect(blocksNewSeries({ adapterKey: null })).toBe(false);
  });
});
