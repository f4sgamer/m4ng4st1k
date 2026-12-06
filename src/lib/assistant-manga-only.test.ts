import { afterEach, describe, expect, it, vi } from "vitest";
import type { AssistantCatalogSeries } from "@/db/queries";
import { aniListNameMatches, identifyAniListManga, verifyAniListManga } from "./anilist";
import {
  OFF_TOPIC_REPLY,
  buildSystemPrompt,
  extractTitleCandidates,
  isClearlyOffTopic,
  parseAssistantPayload,
  recognizeCatalogMentions,
  selectCatalogSlice,
} from "./assistant";

const s = (o: Partial<AssistantCatalogSeries> & { id: number; slug: string; title: string }): AssistantCatalogSeries => ({
  aliases: [],
  publisher: "Yayınevi",
  author: null,
  volumes: 5,
  inStockCount: 5,
  totalCost: 80_000,
  avgPrice: 16_000,
  minPrice: 15_000,
  coverUrl: null,
  completed: false,
  genres: ["Aksiyon"],
  popularity: 100,
  description: null,
  jpVolumes: null,
  jpStatus: "ongoing",
  latestAt: "2025-01-01",
  ...o,
});

const catalog = [
  s({ id: 1, slug: "olum-defteri", title: "Ölüm Defteri", aliases: ["Death Note"], genres: ["Gizem", "Psikolojik"] }),
  s({ id: 2, slug: "berserk", title: "Berserk", genres: ["Karanlık Fantezi", "Aksiyon"] }),
  s({ id: 3, slug: "ask", title: "Aşk", genres: ["Romantik"] }),
  s({ id: 4, slug: "naruto", title: "Naruto", genres: ["Aksiyon"] }),
];

afterEach(() => vi.unstubAllGlobals());

describe("yalnızca manga: konu sınırı", () => {
  it("açıkça manga dışı soruları yakalar", () => {
    expect(isClearlyOffTopic("Bana python ile bir kod yazar mısın?", 0)).toBe(true);
    expect(isClearlyOffTopic("Yarın hava durumu nasıl?", 0)).toBe(true);
    expect(isClearlyOffTopic("Güzel bir film öner", 0)).toBe(true);
    expect(isClearlyOffTopic("Bitcoin yükselir mi?", 0)).toBe(true);
  });

  it("manga işareti ya da tanınan manga varsa asla reddetmez", () => {
    expect(isClearlyOffTopic("Karanlık bir manga öner", 0)).toBe(false);
    expect(isClearlyOffTopic("Futbol mangası öner", 0)).toBe(false);
    expect(isClearlyOffTopic("Berserk gibi bir şey", 1)).toBe(false);
    expect(isClearlyOffTopic("Kafa dağıtacak komik bir şey", 0)).toBe(false);
  });

  it("model offTopic döndürürse öneriler boşaltılır ve sabit manga yanıtı kullanılır", () => {
    const p = parseAssistantPayload(
      JSON.stringify({ offTopic: true, reply: "İşte kodun: print(1)", recommendations: [{ title: "X", reason: "y" }] }),
    );
    expect(p.offTopic).toBe(true);
    expect(p.reply).toBe(OFF_TOPIC_REPLY);
    expect(p.recommendations).toEqual([]);
  });
});

describe("manga tanıma", () => {
  it("katalogdaki mangaları Türkçe/İngilizce adlarından tanır, kısa sıradan kelimeleri atlar", () => {
    const hits = recognizeCatalogMentions("Death Note ve Berserk'i çok sevdim, aşk temalı değil", catalog);
    expect(hits.map((x) => x.slug).sort()).toEqual(["berserk", "olum-defteri"]);
    expect(recognizeCatalogMentions("naruto gibi bir şey", catalog).map((x) => x.slug)).toEqual(["naruto"]);
  });

  it("mesajdan olası manga adlarını çıkarır", () => {
    expect(extractTitleCandidates("Vinland Saga gibi bir şey öner")).toContain("Vinland Saga");
    expect(extractTitleCandidates("Son olarak Chainsaw Man'i okudum, bayıldım")).toContain("Chainsaw Man");
    expect(extractTitleCandidates('"Oyasumi Punpun" tarzında ne var?')).toContain("Oyasumi Punpun");
    expect(extractTitleCandidates("Dorohedoro")).toContain("Dorohedoro");
  });

  it("AniList ad doğrulaması uydurma başlıkları gerçek seriye yapıştırmaz", () => {
    expect(aniListNameMatches("Vinland Saga", ["Vinland Saga"])).toBe(true);
    expect(aniListNameMatches("Chainsaw Man", ["Chainsaw Man", "Chainsaw Man Part 2"])).toBe(true);
    expect(aniListNameMatches("Karanlık Kılıç Efsanesi", ["Berserk"])).toBe(false);
  });

  it("tanınan mangaya benzer katalog serileri ve aynı türler kesite öncelikle girer", () => {
    const big = [
      ...catalog,
      ...Array.from({ length: 30 }, (_, i) => s({ id: 100 + i, slug: `x-${i}`, title: `Seri ${i}`, genres: ["Komedi"] })),
    ];
    const slice = selectCatalogSlice(big, "öner", {
      status: "any",
      maxBudgetTl: null,
      limit: 3,
      focusGenres: ["Psikolojik"],
      mustIncludeIds: [2],
    });
    expect(slice[0].slug).toBe("berserk");
    expect(slice.map((x) => x.slug)).toContain("olum-defteri");
  });

  it("sistem istemi tanınan mangaları, benzerlerini ve manga dışı yasağını içerir", () => {
    const prompt = buildSystemPrompt({
      todayIso: "2026-12-06",
      scope: "all",
      status: "any",
      maxBudgetTl: null,
      catalogSlice: catalog,
      totalCatalogCount: catalog.length,
      aniListItems: [],
      library: null,
      hasGoogleSearch: false,
      recognized: [
        {
          title: "Berserk",
          altTitle: null,
          catalog: catalog[1],
          anilist: null,
          similar: [
            {
              id: 1, titleRomaji: "Vagabond", titleEnglish: null, status: "hiatus", startYear: 1998, volumes: 37,
              chapters: null, averageScore: 90, genres: [], coverUrl: null, siteUrl: null, description: null,
            },
          ],
        },
      ],
    });
    expect(prompt).toContain("yalnızca MANGA için uzmanlaşmış");
    expect(prompt).toContain("TANINAN MANGALAR");
    expect(prompt).toContain("Topluluk onaylı benzer mangalar: Vagabond");
    expect(prompt).toContain('"offTopic": false');
  });
});

describe("AniList doğrulaması (yalnızca manga biçimi)", () => {
  const reply = (media: unknown[]) =>
    new Response(JSON.stringify({ data: { Page: { media } } }), { status: 200, headers: { "Content-Type": "application/json" } });

  it("light novel / roman biçimini reddeder, gerçek mangayı kabul eder", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        reply([
          { id: 5, type: "MANGA", format: "NOVEL", title: { romaji: "Overlord" }, isAdult: false },
        ]),
      ),
    );
    expect((await verifyAniListManga("Overlord")).status).toBe("not_found");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => reply([{ id: 6, type: "MANGA", format: "MANGA", title: { romaji: "Vagabond" }, isAdult: false }])),
    );
    const ok = await verifyAniListManga("Vagabond");
    expect(ok.status).toBe("found");
  });

  it("ağ hatasında 'unavailable' döner (öneriler silinmez)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect((await verifyAniListManga("Vagabond")).status).toBe("unavailable");
  });

  it("tanınan manga için topluluk benzerlerini getirir, manga olmayanları atar", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        reply([
          {
            id: 10, type: "MANGA", format: "MANGA", title: { romaji: "Berserk" }, isAdult: false,
            recommendations: {
              nodes: [
                { rating: 50, mediaRecommendation: { id: 11, type: "MANGA", format: "MANGA", title: { romaji: "Vagabond" } } },
                { rating: 30, mediaRecommendation: { id: 12, type: "MANGA", format: "NOVEL", title: { romaji: "Some Novel" } } },
              ],
            },
          },
        ]),
      ),
    );
    const r = await identifyAniListManga(["Berserk"]);
    expect(r?.item.id).toBe(10);
    expect(r?.similar.map((x) => x.titleRomaji)).toEqual(["Vagabond"]);
  });
});
