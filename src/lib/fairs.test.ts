import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { daysUntil, fairIcs, shortFairDates, fairStatus, formatFairDates, mapsUrl, todayTr, type Fair } from "./fairs";

const fair: Fair = {
  id: 1, slug: "bursa-kitap-fuari-2027", name: "Bursa Kitap Fuarı", kind: "kitap", city: "Bursa",
  venue: "Merinos AKKM Fuar Alanı", address: "Merinos, Osmangazi / Bursa", startDate: "2027-04-10", endDate: "2027-04-18",
  note: "Giriş ücretsiz; saat 10.00–19.00", organizer: "TÜYAP", website: "https://tuyapkitapfuarlari.com.tr/bursa",
  sourceName: null, sourceUrl: null, verified: true, active: true,
};

describe("Fuar takvimi yardımcıları", () => {
  it("tarih aralığını Türkçe biçimler", () => {
    assert.equal(formatFairDates("2026-12-12", "2026-12-20"), "12–20 Aralık 2026");
    assert.equal(formatFairDates("2027-09-25", "2027-10-03"), "25 Eylül – 3 Ekim 2027");
    assert.equal(formatFairDates("2026-12-30", "2027-01-03"), "30 Aralık 2026 – 3 Ocak 2027");
    assert.equal(formatFairDates("2027-05-08", null), "8 Mayıs 2027");
    assert.equal(formatFairDates(null, null), "Tarih henüz açıklanmadı");
    assert.deepEqual(shortFairDates("2026-12-12", "2026-12-20"), { days: "12–20", months: "Ara 2026" });
    assert.deepEqual(shortFairDates("2027-09-25", "2027-10-03"), { days: "25–3", months: "Eyl–Eki 2027" });
  });

  it("fuar durumunu ve kalan günü hesaplar", () => {
    assert.equal(fairStatus(fair, "2027-04-09"), "upcoming");
    assert.equal(fairStatus(fair, "2027-04-10"), "ongoing");
    assert.equal(fairStatus(fair, "2027-04-18"), "ongoing");
    assert.equal(fairStatus(fair, "2027-04-19"), "past");
    assert.equal(fairStatus({ startDate: null, endDate: null }), "tba");
    assert.equal(daysUntil("2027-04-10", "2027-03-31"), 10);
    assert.match(todayTr(new Date("2026-12-08T22:30:00Z")), /^2026-12-09$/);
  });

  it("harita bağlantısı ve takvim dosyası üretir", () => {
    assert.ok(mapsUrl(fair).startsWith("https://www.google.com/maps/search/?api=1&query=Merinos%20AKKM"));
    const ics = fairIcs(fair, "https://mangastik.com", new Date("2026-12-08T10:00:00Z"))!;
    assert.match(ics, /DTSTART;VALUE=DATE:20270410/);
    assert.match(ics, /DTEND;VALUE=DATE:20270419/);
    assert.match(ics, /LOCATION:Merinos AKKM Fuar Alanı\\, Merinos\\, Osmangazi \/ Bursa\\, Bursa/);
    assert.match(ics, /DESCRIPTION:Giriş ücretsiz\\; saat 10\.00–19\.00\\nDüzenleyen: TÜYAP/);
    assert.equal(fairIcs({ ...fair, startDate: null, endDate: null }, "x"), null);
  });
});
