import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { COVER } from "@/db/queries";
import { sanitizeShelfPrefs, type ShelfTheme } from "@/lib/shelf-prefs";

export const SHELF_SORTS = [
  { key: "begenilen", label: "En çok beğenilen" },
  { key: "takip", label: "En çok takip edilen" },
  { key: "gezilen", label: "En çok gezilen" },
  { key: "kalabalik", label: "En kalabalık" },
  { key: "guncel", label: "Son güncellenen" },
] as const;
export type ShelfSort = (typeof SHELF_SORTS)[number]["key"];

export const parseShelfSort = (v: unknown): ShelfSort | null => SHELF_SORTS.find((s) => s.key === v)?.key ?? null;

export type CommunityShelf = {
  userId: string;
  handle: string;
  title: string;
  bio: string;
  theme: ShelfTheme;
  ownedCount: number;
  seriesCount: number;
  followerCount: number;
  likeCount: number;
  views: number;
  isLiked: boolean;
  isFollowing: boolean;
  covers: string[];
};

const ORDER = {
  begenilen: sql`likes DESC, followers DESC, owned DESC`,
  takip: sql`followers DESC, likes DESC, owned DESC`,
  gezilen: sql`views DESC, likes DESC, owned DESC`,
  kalabalik: sql`owned DESC, likes DESC`,
  guncel: sql`updated DESC, likes DESC`,
};

const FILTER = {
  begenilen: sql`likes > 0`,
  takip: sql`followers > 0`,
  gezilen: sql`views > 0`,
  kalabalik: sql`true`,
  guncel: sql`true`,
};

type RawCommunityShelf = {
  userId: string;
  handle: string;
  prefs: unknown;
  ownedCount: number;
  seriesCount: number;
  followerCount: number;
  likeCount: number;
  views: number;
  isLiked: boolean;
  isFollowing: boolean;
  covers: string[];
};

/**
 * Topluluk sayfasındaki raf sıralamaları: herkese açık ve en az bir cildi bulunan tüm raflar
 * beğeni, takip, görüntülenme, cilt sayısı ve son güncelleme tarihine göre listelenir.
 */
export async function communityShelves(sort: ShelfSort, viewerId?: string | null, limit = 9): Promise<CommunityShelf[]> {
  const list = await rows<RawCommunityShelf>(sql`
    WITH owned AS (
      SELECT c.user_id, count(*)::int AS owned, count(DISTINCT v.series_id)::int AS series, max(c.created_at) AS updated
      FROM collection_items c JOIN volumes v ON v.id = c.volume_id
      GROUP BY c.user_id
    ), ranked AS (
      SELECT u.id, u.handle, u.shelf_prefs AS prefs, u.shelf_views AS views,
        o.owned, o.series, o.updated,
        (SELECT count(*)::int FROM shelf_likes l WHERE l.shelf_user_id = u.id) AS likes,
        (SELECT count(*)::int FROM shelf_follows f WHERE f.followed_user_id = u.id) AS followers
      FROM users u JOIN owned o ON o.user_id = u.id
      WHERE u.shelf_public AND u.handle IS NOT NULL
    ), top AS (
      SELECT * FROM ranked WHERE ${FILTER[sort]} ORDER BY ${ORDER[sort]}, id LIMIT ${limit}
    )
    SELECT id AS "userId", handle, prefs, owned AS "ownedCount", series AS "seriesCount",
      followers AS "followerCount", likes AS "likeCount", views,
      ${viewerId ? sql`EXISTS (SELECT 1 FROM shelf_likes l WHERE l.user_id = ${viewerId} AND l.shelf_user_id = top.id)` : sql`false`} AS "isLiked",
      ${viewerId ? sql`EXISTS (SELECT 1 FROM shelf_follows f WHERE f.follower_id = ${viewerId} AND f.followed_user_id = top.id)` : sql`false`} AS "isFollowing",
      coalesce((SELECT array_agg(cov) FROM (
        SELECT DISTINCT ON (v.series_id) ${COVER} AS cov
        FROM collection_items c JOIN volumes v ON v.id = c.volume_id
        WHERE c.user_id = top.id AND ${COVER} IS NOT NULL
        ORDER BY v.series_id, v.number LIMIT 4
      ) t), '{}') AS covers
    FROM top ORDER BY ${ORDER[sort]}, id`);

  return list.map((r) => {
    const prefs = sanitizeShelfPrefs(r.prefs);
    return {
      userId: r.userId,
      handle: r.handle,
      title: prefs.title,
      bio: prefs.bio,
      theme: prefs.theme,
      ownedCount: r.ownedCount,
      seriesCount: r.seriesCount,
      followerCount: r.followerCount,
      likeCount: r.likeCount,
      views: r.views ?? 0,
      isLiked: Boolean(r.isLiked),
      isFollowing: Boolean(r.isFollowing),
      covers: r.covers ?? [],
    };
  });
}
