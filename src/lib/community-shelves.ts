import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { COVER } from "@/db/queries";

export const SHELF_SORTS = [
  { key: "begenilen", label: "En çok beğenilen" },
  { key: "takip", label: "En çok takip edilen" },
  { key: "kalabalik", label: "En kalabalık" },
  { key: "guncel", label: "Son güncellenen" },
] as const;
export type ShelfSort = (typeof SHELF_SORTS)[number]["key"];

export const parseShelfSort = (v: unknown): ShelfSort | null => SHELF_SORTS.find((s) => s.key === v)?.key ?? null;

export type CommunityShelf = {
  userId: string; handle: string; ownedCount: number; seriesCount: number; followerCount: number;
  likeCount: number; isLiked: boolean; covers: string[];
};

const ORDER = {
  begenilen: sql`likes DESC, owned DESC`,
  takip: sql`followers DESC, owned DESC`,
  kalabalik: sql`owned DESC, likes DESC`,
  guncel: sql`updated DESC`,
};
const FILTER = { begenilen: sql`likes > 0`, takip: sql`followers > 0`, kalabalik: sql`true`, guncel: sql`true` };

/**
 * Topluluk sayfasındaki raf sıralamaları. Yalnızca gerçek üyelerin herkese açık ve dolu rafları girer;
 * otomatik sohbet hesaplarının rafı, beğenisi ve takibi sıralamayı ve sayıları etkilemez.
 */
export const communityShelves = (sort: ShelfSort, viewerId?: string | null, limit = 9) => rows<CommunityShelf>(sql`
  WITH bots AS (SELECT user_id FROM community_bot_personas),
  owned AS (
    SELECT c.user_id, count(*)::int AS owned, count(DISTINCT v.series_id)::int AS series, max(c.created_at) AS updated
    FROM collection_items c JOIN volumes v ON v.id = c.volume_id GROUP BY c.user_id
  ), ranked AS (
    SELECT u.id, u.handle, o.owned, o.series, o.updated,
      (SELECT count(*)::int FROM shelf_likes l WHERE l.shelf_user_id = u.id AND l.user_id NOT IN (SELECT user_id FROM bots)) AS likes,
      (SELECT count(*)::int FROM shelf_follows f WHERE f.followed_user_id = u.id AND f.follower_id NOT IN (SELECT user_id FROM bots)) AS followers
    FROM users u JOIN owned o ON o.user_id = u.id
    WHERE u.shelf_public AND u.handle IS NOT NULL AND u.id NOT IN (SELECT user_id FROM bots)
  ), top AS (
    SELECT * FROM ranked WHERE ${FILTER[sort]} ORDER BY ${ORDER[sort]}, id LIMIT ${limit}
  )
  SELECT id AS "userId", handle, owned AS "ownedCount", series AS "seriesCount", followers AS "followerCount", likes AS "likeCount",
    ${viewerId ? sql`EXISTS (SELECT 1 FROM shelf_likes l WHERE l.user_id = ${viewerId} AND l.shelf_user_id = top.id)` : sql`false`} AS "isLiked",
    coalesce((SELECT array_agg(cov) FROM (
      SELECT DISTINCT ON (v.series_id) ${COVER} AS cov
      FROM collection_items c JOIN volumes v ON v.id = c.volume_id
      WHERE c.user_id = top.id AND ${COVER} IS NOT NULL
      ORDER BY v.series_id, v.number LIMIT 4
    ) t), '{}') AS covers
  FROM top ORDER BY ${ORDER[sort]}, id`);
