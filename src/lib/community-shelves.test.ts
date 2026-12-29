import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { communityShelves, parseShelfSort, SHELF_SORTS } from "./community-shelves";

const db = drizzle(new PGlite(), { schema: s });

const U1 = "00000000-0000-4000-8000-000000000101";
const U2 = "00000000-0000-4000-8000-000000000102";
const U3 = "00000000-0000-4000-8000-000000000103";
const U_PRIV = "00000000-0000-4000-8000-000000000104";

beforeAll(async () => {
  await migrate(db, { migrationsFolder: path.resolve("drizzle") });
  (globalThis as { __mfDb?: unknown }).__mfDb = Promise.resolve({ db });

  await db.execute(sql`INSERT INTO publishers (id, slug, name) VALUES (1, 'athica', 'Athica')`);
  await db.execute(sql`INSERT INTO series (id, slug, title, publisher_id, popularity) VALUES (1, 'berserk', 'Berserk', 1, 99), (2, 'vagabond', 'Vagabond', 1, 90)`);
  await db.execute(sql`INSERT INTO volumes (id, series_id, number, slug, search_text) VALUES
    (1, 1, 1, 'berserk-1', 'berserk 1'),
    (2, 1, 2, 'berserk-2', 'berserk 2'),
    (3, 2, 1, 'vagabond-1', 'vagabond 1')`);

  await db.execute(sql`INSERT INTO users (id, email, handle, shelf_public, shelf_views, shelf_prefs) VALUES
    (${U1}, 'u1@ornek.com', 'okur_bir', true, 120, '{"theme":"sakura","title":"Sakura Rafım","bio":"Seinen sever"}'::jsonb),
    (${U2}, 'u2@ornek.com', 'okur_iki', true, 30, '{"theme":"gece","title":"Gece Rafı"}'::jsonb),
    (${U3}, 'u3@ornek.com', 'okur_uc', true, 250, '{}'::jsonb),
    (${U_PRIV}, 'priv@ornek.com', 'gizli_okur', false, 500, '{}'::jsonb)`);

  // U1: 1 cilt (eski), U2: 3 cilt (en yeni), U3: 2 cilt, U_PRIV: 2 cilt (gizli)
  await db.execute(sql`INSERT INTO collection_items (user_id, volume_id, created_at) VALUES
    (${U1}, 1, now() - interval '10 days'),
    (${U2}, 1, now() - interval '3 days'),
    (${U2}, 2, now() - interval '2 days'),
    (${U2}, 3, now() - interval '1 hour'),
    (${U3}, 1, now() - interval '5 days'),
    (${U3}, 2, now() - interval '4 days'),
    (${U_PRIV}, 1, now()),
    (${U_PRIV}, 2, now())`);

  // Beğeniler: U1 -> 2 beğeni, U2 -> 1 beğeni
  await db.execute(sql`INSERT INTO shelf_likes (user_id, shelf_user_id) VALUES
    (${U2}, ${U1}),
    (${U3}, ${U1}),
    (${U1}, ${U2})`);

  // Takipler: U2 -> 2 takipçi, U1 -> 1 takipçi
  await db.execute(sql`INSERT INTO shelf_follows (follower_id, followed_user_id) VALUES
    (${U1}, ${U2}),
    (${U3}, ${U2}),
    (${U2}, ${U1})`);
}, 30_000);

describe("topluluk rafları", () => {
  it("geçerli ve geçersiz sıralama anahtarlarını doğru ayrıştırır", () => {
    for (const item of SHELF_SORTS) {
      expect(parseShelfSort(item.key)).toBe(item.key);
    }
    expect(parseShelfSort("x")).toBeNull();
    expect(parseShelfSort(["begenilen"])).toBeNull();
  });

  it("gizli rafları dışarıda bırakır ve tüm sıralamalarda doğru sırayı döner", async () => {
    const liked = await communityShelves("begenilen", U2);
    expect(liked.map((x) => x.handle)).toEqual(["okur_bir", "okur_iki"]);
    expect(liked[0]).toMatchObject({
      likeCount: 2,
      followerCount: 1,
      views: 120,
      isLiked: true,
      isFollowing: true,
      theme: "sakura",
      title: "Sakura Rafım",
      bio: "Seinen sever",
    });

    const followed = await communityShelves("takip", U1);
    expect(followed.map((x) => x.handle)).toEqual(["okur_iki", "okur_bir"]);
    expect(followed[0].followerCount).toBe(2);
    expect(followed[0].isFollowing).toBe(true);

    const viewed = await communityShelves("gezilen");
    expect(viewed.map((x) => x.handle)).toEqual(["okur_uc", "okur_bir", "okur_iki"]);

    const crowded = await communityShelves("kalabalik");
    expect(crowded.map((x) => x.handle)).toEqual(["okur_iki", "okur_uc", "okur_bir"]);

    const recent = await communityShelves("guncel");
    expect(recent.map((x) => x.handle)).toEqual(["okur_iki", "okur_uc", "okur_bir"]);
  });
});
