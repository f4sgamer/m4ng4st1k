import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { sanitizeBookNote } from "./notes-shared";

describe("Kişisel kitap not defteri doğrulaması", () => {
  it("geçerli metin, çıkartma ve kompakt görsel öğelerini korur", () => {
    const clean = sanitizeBookNote({
      paperTone: "warm",
      rating: 5,
      items: [
        {
          id: "t1",
          type: "text",
          x: 12.34,
          y: 25.67,
          w: 45,
          content: "Muhteşem çizimler!",
          font: "hand",
          fontSize: 22,
          color: "#7C2D12",
          rotation: -4,
        },
        {
          id: "s1",
          type: "sticker",
          x: 70,
          y: 12,
          w: 15,
          stickerId: "coffee",
        },
        {
          id: "img1",
          type: "image",
          x: 50,
          y: 40,
          w: 25,
          dataUrl: "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=",
        },
      ],
    });
    assert.ok(clean);
    assert.equal(clean.paperTone, "warm");
    assert.equal(clean.rating, 5);
    assert.equal(clean.items.length, 3);
    assert.equal(clean.items[0].x, 12.3);
  });

  it("güvensiz görsel protokollerini ve sınır dışı değerleri temizler", () => {
    const clean = sanitizeBookNote({
      paperTone: "invalid-tone",
      rating: 99,
      items: [
        {
          id: "bad-img",
          type: "image",
          x: 10,
          y: 10,
          w: 20,
          dataUrl: "data:image/svg+xml;base64,PHN2Zy8+",
        },
        {
          id: "bad-text",
          type: "text",
          x: 999,
          y: -50,
          w: 500,
          content: "Test",
          font: "unknown",
          fontSize: 999,
          color: "javascript:alert(1)",
        },
      ],
    });
    assert.ok(clean);
    assert.equal(clean.paperTone, "cream");
    assert.equal(clean.rating, null);
    assert.equal(clean.items.length, 1);
    const txt = clean.items[0];
    assert.equal(txt.type, "text");
    if (txt.type === "text") {
      assert.equal(txt.x, 92);
      assert.equal(txt.y, 0);
      assert.equal(txt.w, 96);
      assert.equal(txt.font, "sans");
      assert.equal(txt.fontSize, 64);
      assert.equal(txt.color, "#1C1917");
    }
  });

  it("360 derece serbest döndürmeyi korur ve sınır dışını kırpar", () => {
    const clean = sanitizeBookNote({
      paperTone: "cream",
      rating: null,
      items: [
        { id: "r1", type: "sticker", x: 20, y: 20, w: 16, stickerId: "star", rotation: 270 },
        { id: "r2", type: "sticker", x: 30, y: 30, w: 16, stickerId: "moon", rotation: 720 },
      ],
    });
    assert.ok(clean);
    assert.equal(clean.items[0].rotation, 270);
    assert.equal(clean.items[1].rotation, 360);
  });

  it("35 öğe üstü notları reddeder", () => {
    const tooMany = Array.from({ length: 36 }, (_, i) => ({
      id: `n${i}`,
      type: "sticker",
      x: 10,
      y: 10,
      w: 12,
      stickerId: "star",
    }));
    assert.equal(sanitizeBookNote({ paperTone: "cream", rating: null, items: tooMany }), null);
  });
});

