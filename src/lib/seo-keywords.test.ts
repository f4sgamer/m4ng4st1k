import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { keywordForQuery, normalizeQuery, SEO_KEYWORDS } from "./seo-keywords";

const APP = join(__dirname, "..", "app");

describe("SEO anahtar kelimeleri", () => {
  it("tam 100 anahtar kelime, benzersiz slug ve ana ifade", () => {
    expect(SEO_KEYWORDS).toHaveLength(100);
    expect(new Set(SEO_KEYWORDS.map((k) => k.slug)).size).toBe(100);
    expect(new Set(SEO_KEYWORDS.map((k) => normalizeQuery(k.keyword))).size).toBe(100);
  });

  it("slug'lar URL güvenli", () => {
    for (const k of SEO_KEYWORDS) expect(k.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("şablonla çizilen sayfalar mevcut bir rotayla çakışmaz; özel sayfalar gerçekten var", () => {
    const dirs = new Set(readdirSync(APP));
    for (const k of SEO_KEYWORDS) {
      if (k.kind.t === "existing") expect(existsSync(join(APP, k.slug, "page.tsx"))).toBe(true);
      else expect(dirs.has(k.slug)).toBe(false);
    }
  });

  it("başlık, H1 ve açıklama dolu; başlık ana kelimeyi taşır", () => {
    for (const k of SEO_KEYWORDS) {
      if (k.kind.t === "existing") continue;
      expect(k.title.length).toBeGreaterThan(10);
      expect(k.description.length).toBeGreaterThan(60);
      expect(k.intro.length).toBeGreaterThan(40);
      const words = normalizeQuery(k.keyword).split(" ").filter((w) => w.length > 3 && !["manga", "onerileri"].includes(w));
      const t = normalizeQuery(`${k.title} ${k.h1}`);
      const ok = words.length ? words.some((w) => t.includes(w.slice(0, 4))) : t.includes(normalizeQuery(k.keyword));
      expect(ok, `${k.slug}: ${k.title}`).toBe(true);
    }
  });

  it("site içi aramayı ilgili sayfaya eşler (Türkçe karakter / büyük harf bağımsız)", () => {
    expect(keywordForQuery("En Ucuz Manga Nereden Alınır")?.slug).toBe("en-ucuz-manga-nereden-alinir");
    expect(keywordForQuery("en ucuz manga nereden alinir?")?.slug).toBe("en-ucuz-manga-nereden-alinir");
    expect(keywordForQuery("manga kitap")?.slug).toBe("manga-kitaplari");
    expect(keywordForQuery("naruto manga seti kaç cilt")?.slug).toBe("naruto-manga-seti");
    expect(keywordForQuery("naruto")).toBeUndefined();
  });
});
