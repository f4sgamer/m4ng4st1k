import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { mapAniListStatus, matchesAniListTitle } from "./catalog-sync";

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
});
