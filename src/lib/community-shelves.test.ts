import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const rows = vi.hoisted(() => vi.fn());
vi.mock("@/db/client", () => ({ rows }));
vi.mock("@/db/queries", async () => ({ COVER: (await import("drizzle-orm")).sql`v.cover_file` }));

import { communityShelves, parseShelfSort, SHELF_SORTS } from "./community-shelves";

beforeEach(() => rows.mockReset());

describe("topluluk rafları", () => {
  it("bilinmeyen sıralamayı reddeder", () => {
    expect(parseShelfSort("kalabalik")).toBe("kalabalik");
    expect(parseShelfSort("x")).toBeNull();
    expect(parseShelfSort(["begenilen"])).toBeNull();
  });
  it("her sıralamada otomatik hesapları raf, beğeni ve takipte dışarıda bırakır", () => {
    for (const s of SHELF_SORTS) {
      communityShelves(s.key);
      const { sql } = new PgDialect().sqlToQuery(rows.mock.lastCall![0]);
      expect(sql.match(/NOT IN \(SELECT user_id FROM bots\)/g)).toHaveLength(3);
    }
  });
});
