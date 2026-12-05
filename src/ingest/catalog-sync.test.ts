import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { hasConfirmedNoAnime, mapAniListStatus, matchesAniListTitle } from "./catalog-sync";

describe("Katalog otomatik zenginleştirme (AniList)", () => {
  it("başlık eşleşmesini güvenli şekilde doğrular", () => {
    assert.equal(
      matchesAniListTitle(["Berserk"], { id: 1, title: { romaji: "Berserk", english: "Berserk" } }),
      true,
    );
    assert.equal(
      matchesAniListTitle(["Titana Saldırı", "Attack on Titan"], {
        id: 2,
        title: { romaji: "Shingeki no Kyojin", english: "Attack on Titan" },
      }),
      true,
    );
    assert.equal(
      matchesAniListTitle(["Berserk"], { id: 3, title: { romaji: "One Piece", english: "One Piece" } }),
      false,
    );
  });

  it("AniList durumlarını yerel yayın durumuna eşler", () => {
    assert.equal(mapAniListStatus("FINISHED"), "completed");
    assert.equal(mapAniListStatus("RELEASING"), "ongoing");
    assert.equal(mapAniListStatus("HIATUS"), "hiatus");
    assert.equal(mapAniListStatus(null), null);
  });

  it("AniList ilişkilerinde anime ve hafif roman kaynağı yoksa animesiz olduğunu doğrular", () => {
    assert.equal(
      hasConfirmedNoAnime({ id: 1, title: { romaji: "Oyasumi Punpun" }, relations: { edges: [] } }),
      true,
    );
    assert.equal(
      hasConfirmedNoAnime({
        id: 2,
        title: { romaji: "Chainsaw Man" },
        relations: { edges: [{ relationType: "ADAPTATION", node: { type: "ANIME", format: "TV" } }] },
      }),
      false,
    );
    assert.equal(
      hasConfirmedNoAnime({
        id: 3,
        title: { romaji: "Some LN Manga" },
        relations: { edges: [{ relationType: "SOURCE", node: { type: "MANGA", format: "NOVEL" } }] },
      }),
      false,
    );
  });
});
