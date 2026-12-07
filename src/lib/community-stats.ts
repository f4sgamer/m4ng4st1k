import { sql } from "drizzle-orm";
import { rows } from "@/db/client";

/* ---------- Kullanıcının topluluk özeti (rozetler için) ---------- */

/** "Kurucu üye" rozeti bu tarihten önce topluluğa katkı verenlere verilir. */
export const FOUNDING_UNTIL = "2027-02-01";

export async function communityStats(userId: string) {
  const [r] = await rows<{ reviews: number; helpful: number; posts: number; founder: number }>(sql`
    SELECT (SELECT count(*)::int FROM volume_reviews WHERE user_id = ${userId} AND NOT hidden) AS reviews,
           (SELECT count(*)::int FROM review_votes v JOIN volume_reviews r ON r.id = v.review_id WHERE r.user_id = ${userId} AND NOT r.hidden) AS helpful,
           (SELECT count(*)::int FROM posts WHERE user_id = ${userId} AND NOT hidden) AS posts,
           (CASE WHEN EXISTS (SELECT 1 FROM volume_reviews WHERE user_id = ${userId} AND NOT hidden AND created_at < ${FOUNDING_UNTIL}::date)
                   OR EXISTS (SELECT 1 FROM posts WHERE user_id = ${userId} AND NOT hidden AND created_at < ${FOUNDING_UNTIL}::date)
                 THEN 1 ELSE 0 END) AS founder`);
  return r ?? { reviews: 0, helpful: 0, posts: 0, founder: 0 };
}
