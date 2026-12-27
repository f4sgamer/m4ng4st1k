import { describe, expect, it } from "vitest";
import { genreGuide, inTheme, keywordIndexable, MIN_SERIES, publisherGuide } from "./index-policy";
import { keywordBySlug } from "./seo-keywords";

const s = (title: string, genres: string[] = [], description: string | null = null) => ({ title, genres, author: null, description });
const many = (n: number, g: string) => Array.from({ length: n }, (_, i) => s(`Seri ${i}`, [g]));

describe("dizine açılacak sayfalar", () => {
  it("az serili tür ve konu sayfaları dizine girmez, dolunca girer", () => {
    const k = keywordBySlug("gunluk-yasam-manga-onerileri")!;
    expect(keywordIndexable(k, many(MIN_SERIES - 1, "Günlük Yaşam"))).toBe(false);
    expect(keywordIndexable(k, many(MIN_SERIES, "Günlük Yaşam"))).toBe(true);
    expect(keywordIndexable(keywordBySlug("futbol-manga-onerileri")!, [s("Mavi Kilit", [], "Futbol üzerine")])).toBe(false);
  });
  it("listeye bağlı olmayan sayfalar hep açıktır", () => expect(keywordIndexable(keywordBySlug("manga-nedir")!, [])).toBe(true));
  it("konu Türkçe karakterden bağımsız eşleşir", () => expect(inTheme(s("X", [], "İNTİKAM hikâyesi"), ["intikam"])).toBe(true));
  it("tür ve yayınevi sayfaları rehberine bağlanır", () => {
    expect(genreGuide("shonen")?.slug).toBe("shonen-manga-onerileri");
    expect(publisherGuide("gerekli-seyler")?.slug).toBe("gerekli-seyler-manga");
    expect(publisherGuide("satori")).toBeUndefined();
  });
});
