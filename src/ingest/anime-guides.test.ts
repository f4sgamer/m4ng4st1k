import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  composeSeriesDescription,
  getAnimeGuideMap,
  NO_ANIME_NOTE,
  resolveAnimeGuide,
  stripAnimeDescriptionSuffix,
} from "./anime-guides";

describe("Anime devam rehberi veri tabanı ve açıklama birleştirici", () => {
  const map = getAnimeGuideMap();
  const entries = Object.entries(map);

  it("tüm 740 canlı seriyi ve demo takma adlarını geçerli şemayla içerir", () => {
    assert.ok(entries.length >= 740, `En az 740 kayıt beklenirdi, bulunan: ${entries.length}`);

    const enLeak = /\b(?:Vol\s+\d|Chap\s+\d|Season\s+\d|Abridged|Original Ending|Skips Chap|EP\s+\d)\b/;
    for (const [slug, g] of entries) {
      assert.ok(
        g.status === "aired" || g.status === "announced" || g.status === "none",
        `${slug} geçersiz status: ${g.status}`,
      );
      assert.ok(g.animeNote.trim().length > 0 && g.animeNote.length <= 1200, `${slug} animeNote uzunluğu geçersiz`);
      assert.ok(
        g.descriptionAnimeSentence.trim().length > 0 && g.descriptionAnimeSentence.length <= 500,
        `${slug} descriptionAnimeSentence geçersiz`,
      );
      if (g.animeResumeVolume !== null) {
        assert.ok(
          Number.isInteger(g.animeResumeVolume) && g.animeResumeVolume >= 1 && g.animeResumeVolume <= 500,
          `${slug} geçersiz animeResumeVolume: ${g.animeResumeVolume}`,
        );
      }
      if (g.status === "none") {
        assert.equal(g.animeResumeVolume, null, `${slug} animesiz seride devam cildi null olmalı`);
        assert.match(g.animeNote, /animesi bulunamadı/i, `${slug} animesiz notu standart ifadeyi içermeli`);
      }
      if (g.status === "announced") {
        assert.equal(g.animeResumeVolume, null, `${slug} duyurulmuş seride devam cildi null olmalı`);
        assert.match(g.animeNote, /anime uyarlaması bulunamadı/i, `${slug} duyurulmuş notu net ifade içermeli`);
      }
      assert.equal(enLeak.test(g.animeNote), false, `${slug} animeNote İngilizce kalıntı içeriyor`);
      assert.equal(
        enLeak.test(g.descriptionAnimeSentence),
        false,
        `${slug} descriptionAnimeSentence İngilizce kalıntı içeriyor`,
      );
    }
  });

  it("kritik serileri doğru eşler ve devam ciltlerini eksiksiz verir", () => {
    const csm = resolveAnimeGuide({ slug: "chainsaw-man", title: "Chainsaw Man" });
    assert.ok(csm);
    assert.equal(csm.status, "aired");
    assert.equal(csm.animeResumeVolume, 7);
    assert.match(csm.animeNote, /38\. bölüm/);
    assert.match(csm.animeNote, /Reze/);

    const jjk = resolveAnimeGuide({ slug: "jujutsu-kaisen", title: "Jujutsu Kaisen" });
    assert.ok(jjk);
    assert.equal(jjk.animeResumeVolume, 21);

    const vinland = resolveAnimeGuide({ slug: "vinland-saga", title: "Vinland Saga" });
    assert.ok(vinland);
    assert.equal(vinland.animeResumeVolume, 15);

    const dn = resolveAnimeGuide({ slug: "death-note", title: "Ölüm Defteri / Death Note" });
    assert.ok(dn);
    assert.equal(dn.status, "aired");
    assert.equal(dn.animeResumeVolume, null);

    // Yan roman ana Death Note animesiyle karışmamalı
    const dnNovel = resolveAnimeGuide({ slug: "death-note-l-dunyayi-degistir", title: "Death Note / L Dünyayı Değiştir" });
    assert.ok(dnNovel);
    assert.equal(dnNovel.status, "none");
    assert.equal(dnNovel.replaceBaseDescription, true);

    const bunny = resolveAnimeGuide({ slug: "tavsan-kiz-aslinda-gercek-bir-hayal", title: "Tavşan Kız Aslında Gerçek Bir Hayal" });
    assert.ok(bunny);
    assert.equal(bunny.status, "aired");
    assert.match(bunny.animeNote, /1–3\. bölüm/);

    const aotNr = resolveAnimeGuide({ slug: "titana-saldiri-pismanlik-yok", title: "Titana Saldırı Pişmanlık Yok" });
    assert.ok(aotNr);
    assert.equal(aotNr.status, "aired");
    assert.match(aotNr.animeNote, /OVA/);

    const saoAincrad = resolveAnimeGuide({ slug: "sword-art-online-aincrad", title: "Sword Art Online : Aincrad" });
    assert.ok(saoAincrad);
    assert.equal(saoAincrad.status, "aired");
    assert.match(saoAincrad.animeNote, /1–14\. bölüm/);

    const orv = resolveAnimeGuide({ slug: "omniscient-readers-viewpoint", title: "Omniscient Readers Viewpoint" });
    assert.ok(orv);
    assert.equal(orv.status, "announced");

    const punpun = resolveAnimeGuide({ slug: "iyi-geceler-punpun", title: "İyi Geceler Punpun" });
    assert.ok(punpun);
    assert.equal(punpun.status, "none");
    assert.equal(punpun.animeNote, NO_ANIME_NOTE);
    assert.equal(punpun.animeResumeVolume, null);

    const pcKurusu = resolveAnimeGuide({ slug: "pc-kurusu", title: "Pç Kurusu" });
    assert.ok(pcKurusu);
    assert.equal(pcKurusu.status, "none");

    const witcher = resolveAnimeGuide({ slug: "the-witcher-ronin", title: "The Witcher: Ronin" });
    assert.ok(witcher);
    assert.equal(witcher.status, "none");

    const eleceed = resolveAnimeGuide({ slug: "eleceed", title: "Eleceed" });
    assert.ok(eleceed);
    assert.equal(eleceed.status, "announced");

    // Gelecekteki varyant kapaklı özel baskılar ana seriye düşer
    const csmVariant = resolveAnimeGuide({ slug: "chainsaw-man-yeni-varyant", title: "Chainsaw Man (Varyant Kapak)" });
    assert.ok(csmVariant);
    assert.equal(csmVariant.animeResumeVolume, 7);
  });

  it("seri açıklamasını anime kapsam cümlesiyle idempotent biçimde birleştirir", () => {
    const csm = resolveAnimeGuide({ slug: "chainsaw-man", title: "Chainsaw Man" })!;
    const base = "Borç içindeki Denji, testere iblisiyle birleşip iblis avcısı olur.";
    const once = composeSeriesDescription(base, csm);
    assert.ok(once);
    assert.ok(once.startsWith(base));
    assert.ok(once.includes(csm.descriptionAnimeSentence));

    // İkinci kez uygulandığında cümleyi tekrar etmez
    const twice = composeSeriesDescription(once, csm);
    assert.equal(twice, once);
    assert.equal(stripAnimeDescriptionSuffix(once), base);

    // Açıklaması boş olan seride baseDescription kullanılır
    const doro = resolveAnimeGuide({ slug: "dorohedoro", title: "Dorohedoro" })!;
    assert.ok(doro.baseDescription);
    const composed = composeSeriesDescription(null, doro);
    assert.ok(composed);
    assert.ok(composed.includes(doro.baseDescription));
    assert.ok(composed.includes(doro.descriptionAnimeSentence));
    assert.equal(composeSeriesDescription(composed, doro), composed);

    // replaceBaseDescription: true hatalı önek açıklamasını düzeltir ve idempotent kalır
    const aincrad = resolveAnimeGuide({ slug: "sword-art-online-aincrad", title: "Sword Art Online : Aincrad" })!;
    const fixed = composeSeriesDescription("Kirito, perilerin yaşadığı yeni bir sanal dünyaya girer.", aincrad);
    assert.ok(fixed);
    assert.ok(fixed.includes("Aincrad"));
    assert.ok(!fixed.includes("perilerin"));
    assert.equal(composeSeriesDescription(fixed, aincrad), fixed);
  });
});
