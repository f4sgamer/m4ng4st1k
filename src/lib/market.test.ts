import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  calculateMangastikFees,
  compareCompetitors,
  generateListingCopy,
  suggestFairUsedPrice,
} from "./market-shared";

describe("Mangastik İkinci El Pazar Yeri komisyon ve metin motoru", () => {
  it("satıcıdan %0 komisyon alır ve alıcı güvencesini 9,90 TL–49,00 TL aralığında tutar", () => {
    const low = calculateMangastikFees(15000, 1, "kargo", "alici"); // 150 TL
    assert.equal(low.sellerCommission, 0);
    assert.equal(low.sellerNet, 15000);
    assert.equal(low.buyerProtectionFee, 990); // 150 * 4.9% = 7.35 -> min 9,90 TL
    assert.equal(low.shippingFee, 3990);

    const mid = calculateMangastikFees(50000, 4, "kargo", "alici"); // 500 TL, 4 cilt set
    assert.equal(mid.sellerNet, 50000);
    assert.equal(mid.buyerProtectionFee, 2450); // %4,9 = 24,50 TL
    assert.equal(mid.shippingFee, 5990);

    const high = calculateMangastikFees(250000, 10, "kargo", "alici"); // 2.500 TL koleksiyon seti
    assert.equal(high.sellerNet, 250000);
    assert.equal(high.buyerProtectionFee, 4900); // tavan 49,00 TL!

    const inPerson = calculateMangastikFees(25000, 2, "elden", "alici");
    assert.equal(inPerson.sellerCommission, 0);
    assert.equal(inPerson.buyerProtectionFee, 0);
    assert.equal(inPerson.shippingFee, 0);
    assert.equal(inPerson.buyerTotal, 25000);
  });

  it("150 TL ve 500 TL satışlarda tüm rakiplerden daha avantajlı toplam kesinti sunar ve iade güvencesi verir", () => {
    const at150 = compareCompetitors(15000, 1);
    const mg = at150.find((x) => x.id === "mangastik")!;
    const dolap = at150.find((x) => x.id === "dolap")!;
    const gardrops = at150.find((x) => x.id === "gardrops")!;
    const sahibinden = at150.find((x) => x.id === "sahibinden")!;
    const letgo = at150.find((x) => x.id === "letgo")!;

    assert.equal(mg.refundsBuyerFeeOnReturn, true);
    assert.equal(dolap.refundsBuyerFeeOnReturn, false);
    assert.equal(gardrops.refundsBuyerFeeOnReturn, false);
    assert.equal(sahibinden.refundsBuyerFeeOnReturn, false);
    assert.equal(letgo.refundsBuyerFeeOnReturn, false);

    assert.ok(mg.sellerNet > dolap.sellerNet);
    assert.ok(mg.sellerNet > sahibinden.sellerNet);
    assert.ok(mg.sellerNet > letgo.sellerNet);
    assert.ok(mg.buyerTotal < gardrops.buyerTotal);
    assert.ok(mg.buyerTotal < sahibinden.buyerTotal);
    assert.ok(mg.buyerTotal < letgo.buyerTotal);
  });

  it("otomatik başlık, açıklama ve adil fiyat rehberi üretir", () => {
    const copy = generateListingCopy({
      seriesTitle: "Berserk",
      publisher: "Athica",
      author: "Kentaro Miura",
      isSet: true,
      volumeSpec: "1–5. Cilt",
      condition: "sifir_gibi",
      conditionTags: ["Şeffaf koruma poşetli", "Sigarasız ortam"],
      city: "İstanbul",
      deliveryMode: "ikisi",
      shippingPayer: "alici",
    });
    assert.ok(copy.title.includes("Berserk"));
    assert.ok(copy.title.includes("1–5. Cilt"));
    assert.ok(copy.title.includes("Athica"));
    assert.ok(copy.description.includes("Kentaro Miura"));
    assert.ok(copy.description.includes("Şeffaf koruma poşetli"));
    assert.ok(copy.description.includes("İstanbul"));

    const guide = suggestFairUsedPrice(20000, "cok_iyi", 3);
    assert.ok(guide && guide.min < guide.ideal && guide.ideal < guide.max && guide.max < 60000);
  });
});
