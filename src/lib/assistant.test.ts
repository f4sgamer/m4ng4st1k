import { afterEach, describe, expect, it, vi } from "vitest";
import type { AssistantCatalogSeries } from "@/db/queries";
import { maskApiKey, resolveAiConfigFromRow, validateCustomBaseUrl } from "./ai-config";
import { getDeprecatedModelNotice } from "./ai-providers-meta";
import {
  callAiModel,
  extractJsonObject,
  geminiModelChain,
  isGeminiThinkingLevelModel,
  isOpenAiReasoningModel,
  sortGeminiModelIds,
} from "./ai-providers";
import { detectAniListGenre } from "./anilist";
import {
  buildSystemPrompt,
  matchCatalogSeriesForAssistant,
  parseAssistantPayload,
  selectCatalogSlice,
} from "./assistant";

const makeSeries = (overrides: Partial<AssistantCatalogSeries> & { id: number; slug: string; title: string }): AssistantCatalogSeries => ({
  aliases: [],
  publisher: "Test Yayınevi",
  author: "Test Yazar",
  volumes: 5,
  inStockCount: 5,
  totalCost: 85_000,
  avgPrice: 17_000,
  minPrice: 16_000,
  coverUrl: null,
  completed: false,
  genres: ["Aksiyon"],
  popularity: 500,
  description: null,
  jpVolumes: null,
  jpStatus: "ongoing",
  latestAt: "2025-05-01",
  ...overrides,
});

describe("ai-config", () => {
  it("API anahtarlarını güvenli şekilde maskeler", () => {
    expect(maskApiKey(null)).toBeNull();
    expect(maskApiKey("short")).toBe("••••••••");
    expect(maskApiKey("AIzaSyD1234567890abcd")).toBe("AIza••••abcd");
  });

  it("özel Base URL doğrulaması SSRF adreslerini engeller, güvenli HTTPS ve yerel Ollama'ya izin verir", () => {
    expect(validateCustomBaseUrl("https://api.deepseek.com/v1/")).toEqual({ url: "https://api.deepseek.com/v1" });
    expect(validateCustomBaseUrl("http://127.0.0.1:11434/v1")).toEqual({ url: "http://127.0.0.1:11434/v1" });
    expect(validateCustomBaseUrl("http://localhost:11434/v1")).toEqual({ url: "http://localhost:11434/v1" });
    expect(validateCustomBaseUrl("http://api.example.com/v1").error).toBeTruthy();
    expect(validateCustomBaseUrl("https://169.254.169.254/latest").error).toBeTruthy();
    expect(validateCustomBaseUrl("https://192.168.1.10/v1").error).toBeTruthy();
    expect(validateCustomBaseUrl("https://10.0.0.5/v1").error).toBeTruthy();
  });

  it("DB anahtarı yoksa ortam değişkeninden sağlayıcıyı ve güncel varsayılan modeli otomatik çözer", () => {
    const cfg = resolveAiConfigFromRow(null, { GROQ_API_KEY: "gsk_test_1234567890" });
    expect(cfg.configured).toBe(true);
    expect(cfg.provider).toBe("groq");
    expect(cfg.keySource).toBe("env");
    expect(cfg.model).toBe("openai/gpt-oss-120b");

    const gem = resolveAiConfigFromRow(null, { GEMINI_API_KEY: "AIza_test_1234567890" });
    expect(gem.configured).toBe(true);
    expect(gem.provider).toBe("gemini");
    expect(gem.model).toBe("gemini-4-hydrogen");

    const dbWins = resolveAiConfigFromRow(
      {
        enabled: true,
        provider: "openai",
        apiKey: "sk-db-1234567890",
        model: "gpt-6-luna",
        baseUrl: null,
        webSearch: true,
        dailyLimitPerIp: 40,
      },
      { GEMINI_API_KEY: "AIza_env_should_not_override" },
    );
    expect(dbWins.configured).toBe(true);
    expect(dbWins.provider).toBe("openai");
    expect(dbWins.keySource).toBe("db");
    expect(dbWins.model).toBe("gpt-6-luna");

    const disabled = resolveAiConfigFromRow(
      {
        enabled: false,
        provider: "gemini",
        apiKey: "AIza_1234567890",
        model: null,
        baseUrl: null,
        webSearch: true,
        dailyLimitPerIp: 30,
      },
      {},
    );
    expect(disabled.configured).toBe(false);
  });

  it("eski/deprecated modelleri tespit edip güncel öneri döndürür", () => {
    expect(getDeprecatedModelNotice("gemini", "gemini-2.5-flash")?.replacement).toBe("gemini-4-hydrogen");
    expect(getDeprecatedModelNotice("gemini", "gemini-4-hydrogen")).toBeNull();
    expect(getDeprecatedModelNotice("groq", "llama-3.3-70b-versatile")?.replacement).toBe("openai/gpt-oss-120b");
    expect(getDeprecatedModelNotice("openai", "gpt-4o-mini")?.replacement).toBe("gpt-6-luna");
    expect(getDeprecatedModelNotice("openai", "gpt-6-luna")).toBeNull();
  });
});

describe("ai-providers & anilist helpers", () => {
  it("Gemini 3.x/4.x ve OpenAI GPT-5/6 model ailelerini doğru tanır ve sıralar", () => {
    expect(isGeminiThinkingLevelModel("gemini-4-hydrogen")).toBe(true);
    expect(isGeminiThinkingLevelModel("gemini-4-neon")).toBe(true);
    expect(isGeminiThinkingLevelModel("gemini-3.8-flash")).toBe(true);
    expect(isGeminiThinkingLevelModel("gemini-3.5-flash-lite")).toBe(true);
    expect(isGeminiThinkingLevelModel("gemini-2.5-flash")).toBe(false);
    expect(isGeminiThinkingLevelModel("gemini-4-live")).toBe(false);

    expect(isOpenAiReasoningModel("gpt-6-luna")).toBe(true);
    expect(isOpenAiReasoningModel("gpt-6.2-sol")).toBe(true);
    expect(isOpenAiReasoningModel("gpt-5.4-nano")).toBe(true);
    expect(isOpenAiReasoningModel("gpt-4.1-mini")).toBe(false);

    const sorted = sortGeminiModelIds([
      { id: "gemini-2.5-flash", displayName: "2.5 Flash" },
      { id: "gemini-3.8-flash", displayName: "3.8 Flash" },
      { id: "gemini-4-carbon", displayName: "4 Carbon" },
      { id: "gemini-4-hydrogen", displayName: "4 Hydrogen" },
      { id: "gemini-3.5-flash-lite", displayName: "3.5 Flash-Lite" },
    ]);
    expect(sorted.map((m) => m.id)).toEqual([
      "gemini-4-hydrogen",
      "gemini-4-carbon",
      "gemini-3.8-flash",
      "gemini-3.5-flash-lite",
      "gemini-2.5-flash",
    ]);
  });

  it("extractJsonObject düz, markdown bloklu ve ön metinli JSON yanıtlarını ayrıştırır", () => {
    expect(extractJsonObject('{"reply":"Selam","recommendations":[]}')).toEqual({
      reply: "Selam",
      recommendations: [],
    });
    expect(
      extractJsonObject('İşte yanıt:\n```json\n{"reply":"Hazır","followUps":["Devam"]}\n```\nİyi okumalar!'),
    ).toEqual({
      reply: "Hazır",
      followUps: ["Devam"],
    });
    expect(extractJsonObject("Hiç JSON yok burada")).toBeNull();
  });

  it("Türkçe sorgudan AniList türünü tespit eder", () => {
    expect(detectAniListGenre("karanlık korku mangası öner")).toBe("Horror");
    expect(detectAniListGenre("sakin günlük yaşam ve huzur")).toBe("Slice of Life");
    expect(detectAniListGenre("sürpriz yap bana")).toBeNull();
  });
});

describe("assistant catalog slicing, matching & prompt", () => {
  const catalog: AssistantCatalogSeries[] = [
    makeSeries({
      id: 1,
      slug: "olum-defteri",
      title: "Ölüm Defteri",
      aliases: ["Death Note"],
      genres: ["Gizem", "Shonen"],
      completed: true,
      volumes: 12,
      inStockCount: 12,
      totalCost: 190_000,
      latestAt: "2023-03-01",
    }),
    makeSeries({
      id: 2,
      slug: "yeni-nesil-seri-2026",
      title: "Kagurabachi",
      aliases: ["Kagurabachi"],
      genres: ["Aksiyon", "Fantastik"],
      completed: false,
      volumes: 2,
      inStockCount: 2,
      totalCost: 38_000,
      latestAt: "2026-11-28",
      popularity: 120,
    }),
    makeSeries({
      id: 3,
      slug: "tek-cilt-dram",
      title: "Elveda Eri",
      aliases: ["Goodbye Eri"],
      genres: ["Dram"],
      completed: true,
      volumes: 1,
      inStockCount: 1,
      totalCost: 22_000,
      latestAt: "2025-10-10",
    }),
  ];

  it("selectCatalogSlice bütçe ve durum filtresini uygular ve yeni eklenen serileri dahil eder", () => {
    const cheap = selectCatalogSlice(catalog, "kısa aksiyon", {
      status: "any",
      maxBudgetTl: 500,
      limit: 10,
    });
    expect(cheap.map((x) => x.slug)).toContain("yeni-nesil-seri-2026");
    expect(cheap.map((x) => x.slug)).toContain("tek-cilt-dram");
    expect(cheap.map((x) => x.slug)).not.toContain("olum-defteri");

    const oneshots = selectCatalogSlice(catalog, "tek cilt", {
      status: "oneshot",
      maxBudgetTl: null,
      limit: 10,
    });
    expect(oneshots.map((x) => x.slug)).toEqual(["tek-cilt-dram"]);
  });

  it("matchCatalogSeriesForAssistant slug, Türkçe ad ve İngilizce alias üzerinden doğru eşleştirir", () => {
    expect(
      matchCatalogSeriesForAssistant({ title: "Death Note", altTitle: null, slug: null }, catalog)?.slug,
    ).toBe("olum-defteri");
    expect(
      matchCatalogSeriesForAssistant({ title: "Ölüm Defteri", altTitle: "Death Note", slug: "olum-defteri" }, catalog)?.slug,
    ).toBe("olum-defteri");
    expect(
      matchCatalogSeriesForAssistant({ title: "Goodbye Eri", altTitle: null, slug: null }, catalog)?.slug,
    ).toBe("tek-cilt-dram");
    expect(
      matchCatalogSeriesForAssistant({ title: "Tamamen Yeni Bir 2027 Serisi", altTitle: "Brand New 2027", slug: null }, catalog),
    ).toBeNull();
  });

  it("parseAssistantPayload yapısal JSON ve düz metin geri dönüşünü temiz işler", () => {
    const parsed = parseAssistantPayload(
      JSON.stringify({
        reply: "Sana harika iki önerim var.",
        recommendations: [
          {
            title: "Kagurabachi",
            altTitle: "Kagurabachi",
            slug: "yeni-nesil-seri-2026",
            reason: "Yeni nesil yüksek tempolu kılıç aksiyonu.",
            moodTag: "Modern Aksiyon",
            estimatedInfo: null,
          },
        ],
        followUps: ["Daha karanlık öner", "Kısa bitmiş seri"],
      }),
    );
    expect(parsed.reply).toBe("Sana harika iki önerim var.");
    expect(parsed.recommendations).toHaveLength(1);
    expect(parsed.recommendations[0].slug).toBe("yeni-nesil-seri-2026");
    expect(parsed.followUps).toEqual(["Daha karanlık öner", "Kısa bitmiş seri"]);

    const plainFallback = parseAssistantPayload("Kısa düz yanıt.");
    expect(plainFallback.reply).toBe("Kısa düz yanıt.");
    expect(plainFallback.recommendations).toEqual([]);
  });

  it("buildSystemPrompt canlı tarih, kapsam kuralı, kitaplık ve AniList verisini dahil eder", () => {
    const prompt = buildSystemPrompt({
      todayIso: "2026-12-05",
      scope: "all",
      status: "any",
      maxBudgetTl: 1000,
      catalogSlice: catalog,
      totalCatalogCount: catalog.length,
      aniListItems: [
        {
          id: 999,
          titleRomaji: "Ichi the Witch",
          titleEnglish: "Ichi the Witch",
          status: "ongoing",
          startYear: 2024,
          volumes: 4,
          chapters: 40,
          averageScore: 79,
          genres: ["Fantastik", "Aksiyon"],
          coverUrl: null,
          siteUrl: "https://anilist.co/manga/999",
          description: null,
        },
      ],
      library: { ownedTitles: ["Ölüm Defteri"], favoriteTitles: ["Elveda Eri"] },
      hasGoogleSearch: true,
    });
    expect(prompt).toContain("2026-12-05");
    expect(prompt).toContain("[yeni-nesil-seri-2026] Kagurabachi");
    expect(prompt).toContain("Ichi the Witch");
    expect(prompt).toContain("Favoriler: Elveda Eri");
    expect(prompt).toContain("Google Search");
  });
});

describe("Gemini kota yedeği", () => {
  afterEach(() => vi.unstubAllGlobals());

  const cfg = resolveAiConfigFromRow(
    { enabled: true, provider: "gemini", apiKey: "AIzaTEST", model: "gemini-4-hydrogen", baseUrl: null, webSearch: true, dailyLimitPerIp: 30 },
    {},
  );
  const ok = (text: string) =>
    new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
  const quota = () =>
    new Response(JSON.stringify({ error: { message: "Quota exceeded ... limit: 0, model: x" } }), { status: 429 });

  it("yedek zinciri seçili modeli başa alır ve tekrar etmez", () => {
    expect(geminiModelChain("gemini-4-hydrogen")).toEqual(["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-2.5-flash"]);
    expect(geminiModelChain("gemini-2.5-flash")).toEqual(["gemini-2.5-flash", "gemini-3.8-flash"]);
  });

  it("arama kotası dolunca aramasız, model kotası dolunca yedek modelle yanıt verir", async () => {
    const calls: { model: string; search: boolean }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        const model = decodeURIComponent(url.split("/models/")[1].split(":")[0]);
        const search = String(init.body).includes("google_search");
        calls.push({ model, search });
        return model === "gemini-2.5-flash" ? ok('{"ok":true}') : quota();
      }),
    );
    const res = await callAiModel(cfg, { systemPrompt: "s", messages: [{ role: "user", content: "m" }], allowSearch: true });
    expect(res.model).toBe("gemini-2.5-flash");
    expect(calls[0]).toEqual({ model: "gemini-4-hydrogen", search: true });
    expect(calls[1]).toEqual({ model: "gemini-4-hydrogen", search: false });
    expect(calls.at(-1)?.model).toBe("gemini-2.5-flash");
  });

  it("tüm modeller kotadaysa ilk modelin anlaşılır hatasını döndürür", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => quota()));
    await expect(
      callAiModel(cfg, { systemPrompt: "s", messages: [{ role: "user", content: "m" }] }),
    ).rejects.toMatchObject({ status: 429, message: expect.stringContaining("ücretsiz katmanında") });
  });
});
