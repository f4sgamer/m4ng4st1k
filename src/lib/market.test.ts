import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  calculateMangastikFees,
  generateListingCopy,
  suggestFairUsedPrice,
} from "./market-shared";

describe("Mangastik İkinci El Pazar Yeri ücret ve metin motoru", () => {
  it("dengeli %5 satıcı (min 7,50 / tavan 125 TL) ve %4,9 + 4,90 TL alıcı güvencesi (tavan 79 TL) hesaplar", () => {
    const low = calculateMangastikFees(10000, 1, "kargo", "alici"); // 100 TL
    assert.equal(low.sellerCommission, 750); // min 7,50 TL
    assert.equal(low.sellerNet, 9250);
    assert.equal(low.buyerProtectionFee, 980); // 4,90 + 4,90 = 9,80 TL
    assert.equal(low.shippingFee, 3990);

    const mid = calculateMangastikFees(50000, 4, "kargo", "alici"); // 500 TL, 4 cilt set
    assert.equal(mid.sellerCommission, 2500); // %5 = 25 TL
    assert.equal(mid.sellerNet, 47500);
    assert.equal(mid.buyerProtectionFee, 2940); // 4,90 + 24,50 = 29,40 TL
    assert.equal(mid.shippingFee, 5990);

    const high = calculateMangastikFees(300000, 10, "kargo", "alici"); // 3.000 TL koleksiyon seti
    assert.equal(high.sellerCommission, 12500); // tavan 125 TL!
    assert.equal(high.sellerNet, 287500);
    assert.equal(high.buyerProtectionFee, 7900); // tavan 79 TL!

    const inPerson = calculateMangastikFees(25000, 2, "elden", "alici");
    assert.equal(inPerson.sellerCommission, 0);
    assert.equal(inPerson.buyerProtectionFee, 0);
    assert.equal(inPerson.shippingFee, 0);
    assert.equal(inPerson.buyerTotal, 25000);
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
