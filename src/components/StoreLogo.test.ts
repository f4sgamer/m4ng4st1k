import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ADAPTERS } from "@/ingest/registry";
import { resolveStoreLogo, STORE_LOGOS } from "./StoreLogo";

const PUBLIC_DIR = path.resolve(process.cwd(), "public");

describe("StoreLogo varlıkları", () => {
  it("tüm aktif mağaza adaptörleri için resmi logo dosyası tanımlar", () => {
    for (const adapter of ADAPTERS) {
      const bySlug = resolveStoreLogo(adapter.store.slug, adapter.store.name);
      const byName = resolveStoreLogo(null, adapter.store.name);
      expect(bySlug, `${adapter.store.slug} slug ile eşleşmeli`).not.toBeNull();
      expect(byName, `${adapter.store.name} ad ile eşleşmeli`).toEqual(bySlug);
    }
  });

  it("tüm pazaryeri satış ortakları ve örnek mağazalar için logo eşler", () => {
    const channels: [string, string][] = [
      ["amazon-tr", "Amazon.com.tr"],
      ["trendyol", "Trendyol"],
      ["hepsiburada", "Hepsiburada"],
      ["bkm-kitap", "BKM Kitap"],
      ["pandora", "Pandora"],
    ];
    for (const [slug, name] of channels) {
      const bySlug = resolveStoreLogo(slug, name);
      const byName = resolveStoreLogo(null, name);
      expect(bySlug, `${slug} eşleşmeli`).not.toBeNull();
      expect(byName, `${name} ad ile eşleşmeli`).toEqual(bySlug);
    }
  });

  it("tanımlı her logo (full ve icon) public/logos altında geçerli ve dolu dosya olarak bulunur", () => {
    for (const [slug, asset] of Object.entries(STORE_LOGOS)) {
      for (const field of ["full", "icon"] as const) {
        const rel = asset[field];
        expect(rel, `${slug}.${field} /logos/ ile başlamalı`).toMatch(/^\/logos\/.+\.(svg|png|webp)$/);
        const abs = path.join(PUBLIC_DIR, rel.slice(1));
        expect(fs.existsSync(abs), `${abs} dosyası var olmalı`).toBe(true);
        const stat = fs.statSync(abs);
        expect(stat.size, `${abs} boş olmamalı`).toBeGreaterThan(200);
      }
    }
  });
});
