import { cache } from "react";
import { cookies } from "next/headers";
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { currentUser } from "@/lib/auth";
import { todayTr } from "@/lib/fairs";
import { DEFAULT_SEASON, describeSeason, isSeasonKey, resolveSeason, type Season, type SeasonSettings } from "@/lib/season";

export const SEASON_PREVIEW_COOKIE = "tema-onizleme";

export async function getSeasonSettings(): Promise<SeasonSettings> {
  try {
    const [r] = await rows<{ mode: string; until: string | null; effects: boolean; disabled: string }>(sql`
      SELECT mode, until::text AS until, effects, disabled FROM season_settings WHERE id = 1`);
    if (!r) return DEFAULT_SEASON;
    return {
      mode: r.mode === "off" || isSeasonKey(r.mode) ? r.mode : "auto",
      until: r.until,
      effects: r.effects,
      disabled: r.disabled.split(",").filter(isSeasonKey),
    };
  } catch {
    return DEFAULT_SEASON;
  }
}

/** Bu istekte gösterilecek tema. Önizleme çerezi yalnızca yöneticide geçerlidir. */
export const getSeason = cache(async (): Promise<{ season: Season | null; preview: boolean }> => {
  const today = todayTr();
  const wanted = (await cookies()).get(SEASON_PREVIEW_COOKIE)?.value;
  if (isSeasonKey(wanted) && (await currentUser())?.role === "admin") {
    return { season: describeSeason(wanted, today), preview: true };
  }
  return { season: resolveSeason(await getSeasonSettings(), today), preview: false };
});
