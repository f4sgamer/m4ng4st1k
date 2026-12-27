import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bannerForPath, OG_BANNERS } from "./og-banners";
import { pageMeta } from "./seo";

describe("paylaşım kartları", () => {
  it("her banner için görsel dosyası var", () => {
    expect(OG_BANNERS.filter((b) => !existsSync(`public/og/${b}.jpg`))).toEqual([]);
  });

  it("yola göre doğru banner seçilir", () => {
    expect(bannerForPath("/")).toBe("ana");
    expect(bannerForPath("/takvim")).toBe("takvim");
    expect(bannerForPath("/tur/aksiyon")).toBe("kesfet");
    expect(bannerForPath("/haberler?kategori=fuar")).toBe("haberler");
    expect(bannerForPath("/hakkimizda")).toBe("ana");
  });

  it("pageMeta: açık görsel ve banner, yol varsayılanının önüne geçer", () => {
    const base = { title: "t", description: "d", path: "/kesfet" };
    const url = (m: ReturnType<typeof pageMeta>) => (m.openGraph?.images as { url: string }[])[0].url;
    expect(url(pageMeta(base))).toContain("/og/kesfet.jpg");
    expect(url(pageMeta({ ...base, banner: "manga" }))).toContain("/og/manga.jpg");
    expect(url(pageMeta({ ...base, images: [{ url: "/kapak.jpg" }] }))).toBe("/kapak.jpg");
  });
});
