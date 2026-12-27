import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

// Layout'taki yetki kontrolü alt sayfanın içeriğinin yanıta yazılmasını engellemez; her sayfa kendisi kontrol etmeli.
it("bütün yönetim sayfaları veriyi okumadan önce yetkiyi kendisi kontrol eder", () => {
  const dir = path.resolve("src/app/yonetim");
  const pages = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => path.basename(f) === "page.tsx");
  expect(pages.length).toBeGreaterThan(5);
  const open = pages.filter((f) => {
    const body = readFileSync(path.join(dir, f), "utf8").split("export default async function")[1] ?? "";
    const first = body.indexOf("await ");
    return first < 0 || !body.slice(first).startsWith("await requireAdmin()");
  });
  expect(open).toEqual([]);
});
