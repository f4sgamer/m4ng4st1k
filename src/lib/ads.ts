import { sql } from "drizzle-orm";
import { rows } from "@/db/client";

export type AdSettings = {
  enabled: boolean;
  adsenseClient: string | null;
  slotHome: string | null;
  slotNews: string | null;
  slotCatalog: string | null;
  adsTxtExtra: string | null;
};

const EMPTY_ADS: AdSettings = {
  enabled: false,
  adsenseClient: null,
  slotHome: null,
  slotNews: null,
  slotCatalog: null,
  adsTxtExtra: null,
};

/** Google AdSense yayıncı kimliği doğrulaması (`ca-pub-...`). */
export function normalizeAdsenseClient(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  if (/^ca-pub-\d{10,20}$/.test(s)) return s;
  if (/^pub-\d{10,20}$/.test(s)) return `ca-${s}`;
  return null;
}

/** Reklam birimi (slot) kimliği doğrulaması (yalnızca rakam). */
export function normalizeAdSlot(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  return /^\d{6,20}$/.test(s) ? s : null;
}

/** `ads.txt` çıktısını oluşturur. */
export function buildAdsTxt(settings: Pick<AdSettings, "adsenseClient" | "adsTxtExtra">): string {
  const lines: string[] = [];
  if (settings.adsenseClient && /^ca-pub-\d{10,20}$/.test(settings.adsenseClient)) {
    const pubId = settings.adsenseClient.replace(/^ca-/, "");
    lines.push(`google.com, ${pubId}, DIRECT, f08c47fec0942fa0`);
  }
  if (settings.adsTxtExtra?.trim()) {
    for (const line of settings.adsTxtExtra.split(/\r?\n/)) {
      const clean = line.trim();
      if (clean && !lines.includes(clean)) lines.push(clean);
    }
  }
  return lines.join("\n") + (lines.length ? "\n" : "");
}

/** Veritabanı ve ortam değişkeni yedeğinden etkin reklam ayarlarını yükler. */
export async function getAdSettings(): Promise<AdSettings> {
  try {
    const [row] = await rows<AdSettings>(sql`
      SELECT enabled, adsense_client AS "adsenseClient",
             slot_home AS "slotHome", slot_news AS "slotNews",
             slot_catalog AS "slotCatalog", ads_txt_extra AS "adsTxtExtra"
      FROM ad_settings
      WHERE id = 1
      LIMIT 1
    `);
    const envClient = process.env.NEXT_PUBLIC_ADSENSE_CLIENT?.trim() || null;
    if (!row) {
      return envClient ? { ...EMPTY_ADS, enabled: true, adsenseClient: envClient } : EMPTY_ADS;
    }
    return {
      ...row,
      adsenseClient: row.adsenseClient || envClient,
    };
  } catch {
    return EMPTY_ADS;
  }
}
