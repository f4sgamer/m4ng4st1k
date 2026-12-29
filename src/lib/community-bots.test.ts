import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, describe, expect, it } from "vitest";
import { rows } from "@/db/client";
import * as s from "@/db/schema";
import {
  BOT_EMAIL_DOMAIN,
  BOT_PERSONAS,
  isPersonaActiveAt,
  nextTickDelayMs,
  sanitizeBotText,
  sanitizeBotTitle,
  toAsciiTurkish,
} from "./community-bots-personas";
import {
  bootstrapInitialChat,
  drainBotQueue,
  ensureBotPersonas,
  getBotOverview,
  runBotProfileInteraction,
  runCommunityBotCycle,
  seedBotProfileInteractions,
  updateBotSettings,
} from "./community-bots";
import { notify } from "./notify";
import { findLinks, isValidHandle } from "./community-shared";

const db = drizzle(new PGlite(), { schema: s });
const HUMAN_ID = "00000000-0000-4000-8000-000000000099";

beforeAll(async () => {
  await migrate(db, { migrationsFolder: path.resolve("drizzle") });
  (globalThis as { __mfDb?: unknown }).__mfDb = Promise.resolve({ db });
  // EnsureRooms global önbelleği test DB'sinde taze çalışsın.
  (globalThis as { __sohbetOdaKuruldu?: unknown }).__sohbetOdaKuruldu = undefined;

  await db.execute(sql`INSERT INTO publishers (id, slug, name) VALUES (1, 'athica', 'Athica'), (2, 'gerekli-seyler', 'Gerekli Şeyler')`);
  await db.execute(sql`INSERT INTO genres (id, slug, name) VALUES (1, 'seinen', 'Seinen'), (2, 'shonen', 'Shonen'), (3, 'korku', 'Korku')`);
  await db.execute(sql`INSERT INTO stores (id, slug, name, homepage, adapter_key, source_type) VALUES (1, 'kitapyurdu', 'Kitapyurdu', 'https://www.kitapyurdu.com/', 'kitapyurdu', 'sample')`);
  await db.execute(sql`INSERT INTO series (id, slug, title, publisher_id, popularity) VALUES
    (1, 'berserk', 'Berserk', 1, 99),
    (2, 'one-piece', 'One Piece', 2, 100),
    (3, 'chainsaw-man', 'Chainsaw Man', 2, 95)`);
  await db.execute(sql`INSERT INTO series_genres (series_id, genre_id) VALUES (1, 1), (2, 2), (3, 2), (3, 3)`);
  await db.execute(sql`INSERT INTO volumes (id, series_id, number, slug, search_text) VALUES
    (1, 1, 1, 'berserk-cilt-1', 'berserk 1'),
    (2, 1, 2, 'berserk-cilt-2', 'berserk 2'),
    (3, 2, 1, 'one-piece-cilt-1', 'one piece 1'),
    (4, 2, 2, 'one-piece-cilt-2', 'one piece 2'),
    (5, 3, 1, 'chainsaw-man-cilt-1', 'chainsaw man 1')`);
  await db.execute(sql`INSERT INTO listings (store_id, volume_id, external_id, url, raw_title, price, list_price, in_stock, match_status) VALUES
    (1, 1, 'ex-1', 'https://www.kitapyurdu.com/1', 'Berserk 1. Cilt', 19900, 32000, true, 'auto'),
    (1, 3, 'ex-2', 'https://www.kitapyurdu.com/2', 'One Piece 1. Cilt', 12900, 19000, true, 'auto')`);
  await db.execute(sql`INSERT INTO news_items (id, slug, title, summary, url, source, language, published_at) VALUES
    (1, 'berserk-yeni-cilt', 'Berserk yeni Türkçe cilt tarihi açıklandı', 'Yeni cilt yolda.', 'https://kayiprihtim.com/', 'Kayıp Rıhtım', 'tr', now() - interval '3 hours')`);
  await db.execute(sql`INSERT INTO users (id, email, handle, email_verified_at) VALUES
    (${HUMAN_ID}, 'gercek@ornek.com', 'gercek_okur', now())`);
}, 30_000);

describe("topluluk bot profilleri (saf)", () => {
  it("tam 50 benzersiz ve geçerli Türk kullanıcı profili içerir", () => {
    expect(BOT_PERSONAS).toHaveLength(50);
    const keys = new Set(BOT_PERSONAS.map((p) => p.key));
    const handles = new Set(BOT_PERSONAS.map((p) => p.handle));
    const emails = new Set(BOT_PERSONAS.map((p) => p.email));
    expect(keys.size).toBe(50);
    expect(handles.size).toBe(50);
    expect(emails.size).toBe(50);
    expect(BOT_PERSONAS.filter((p) => p.asciiKeyboard).length).toBeGreaterThanOrEqual(8);
    expect(BOT_PERSONAS.filter((p) => p.casualSlang).length).toBeGreaterThanOrEqual(8);
    expect(BOT_PERSONAS.filter((p) => !p.asciiKeyboard && !p.casualSlang).length).toBeGreaterThanOrEqual(10);
    expect(BOT_PERSONAS.filter((p) => p.handle.includes(".")).length).toBeGreaterThanOrEqual(15);
    expect(BOT_PERSONAS.filter((p) => p.handle.includes("_")).length).toBeGreaterThanOrEqual(15);
    expect(BOT_PERSONAS.filter((p) => /([a-z])\1/.test(p.handle)).length).toBeGreaterThanOrEqual(10);
    for (const p of BOT_PERSONAS) {
      expect(isValidHandle(p.handle), p.handle).toBe(true);
      expect(findLinks(p.handle), p.handle).toEqual([]);
      expect(p.email.endsWith(`@${BOT_EMAIL_DOMAIN}`)).toBe(true);
    }
  });

  it("aktiflik saat aralığı gece yarısını geçse de doğru çalışır", () => {
    const nightOwl = BOT_PERSONAS.find((p) => p.key === "mertcan")!;
    expect(isPersonaActiveAt(nightOwl, 23)).toBe(true);
    expect(isPersonaActiveAt(nightOwl, 2)).toBe(true);
    expect(isPersonaActiveAt(nightOwl, 9)).toBe(false);

    const daytime = BOT_PERSONAS.find((p) => p.key === "eylul_okur")!;
    expect(isPersonaActiveAt(daytime, 10)).toBe(true);
    expect(isPersonaActiveAt(daytime, 3)).toBe(false);
  });

  it("gece geç saatte bekleme süresi akşam prime-time'dan belirgin şekilde uzundur", () => {
    const night = nextTickDelayMs(4, () => 0.5);
    const evening = nextTickDelayMs(21, () => 0.5);
    expect(night).toBeGreaterThan(evening * 2);
  });

  it("yapay zekâ klişelerini temizler, doğal Discord dilini korur, kuralsız metni reddeder", () => {
    expect(sanitizeBotText('"Harika bir soru! bence 3. ciltten sonra baya açılıyo. Siz ne düşünüyorsunuz?"'))
      .toBe("bence 3. ciltten sonra baya açılıyo.");
    expect(sanitizeBotText("eylul.suu: valla kargo şubede yatıyo"))
      .toBe("valla kargo şubede yatıyo");
    expect(sanitizeBotText("fiyatlar yine uçmuş aq")).toBe("fiyatlar yine uçmuş aq");
    expect(sanitizeBotText("kargo gelmedi amk")).toBe("kargo gelmedi amk");
    expect(toAsciiTurkish("bu şekilde yazabileceğine inanıyorum ben çoğu kişinin"))
      .toBe("bu sekilde yazabilecegine inaniyorum ben cogu kisinin");
    expect(sanitizeBotText("burdan oku https://mangadenizi.net/berserk")).toBeNull();
    expect(sanitizeBotText("bu çeviri siktir et")).toBeNull();
    expect(sanitizeBotTitle("Kısa")).toBeNull();
    expect(sanitizeBotTitle("Berserk baskı kalitesi hakkında ne düşünüyosunuz?")).toBe("Berserk baskı kalitesi hakkında ne düşünüyosunuz?");
  });
});

describe("topluluk sohbet aktifliği (veritabanı)", () => {
  it("50 kullanıcıyı idempotent kurar, şifresiz ve e-posta güvenlidir", async () => {
    const first = await ensureBotPersonas();
    const second = await ensureBotPersonas();
    expect(first).toHaveLength(50);
    expect(second).toHaveLength(50);

    const dbUsers = await rows<{ pw: string | null; verified: string | null; items: number }>(sql`
      SELECT u.password_hash AS pw, u.email_verified_at::text AS verified,
             (SELECT count(*)::int FROM collection_items c WHERE c.user_id = u.id) AS items
      FROM community_bot_personas bp JOIN users u ON u.id = bp.user_id`);
    expect(dbUsers).toHaveLength(50);
    for (const u of dbUsers) {
      expect(u.pw).toBeNull();
      expect(u.verified).toBeNull();
      expect(u.items).toBeGreaterThan(0);
    }

    // Bot hesabına bildirim gitse bile mail_outbox'a asla e-posta kuyruklanmaz.
    await notify(first[0].userId, "mention", "test", "/sohbet");
    const mails = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM mail_outbox`);
    expect(mails[0].n).toBe(0);

    // Başlangıç profil etkileşimleri yalnızca botlar arasında ve herkese açık raflarda idempotent kurulmuştur.
    const [stats] = await rows<{ likes: number; follows: number; selfLikes: number; privateLikes: number; humanTargeted: number }>(sql`
      SELECT
        (SELECT count(*)::int FROM shelf_likes) AS likes,
        (SELECT count(*)::int FROM shelf_follows) AS follows,
        (SELECT count(*)::int FROM shelf_likes WHERE user_id = shelf_user_id) AS "selfLikes",
        (SELECT count(*)::int FROM shelf_likes l JOIN users u ON u.id = l.shelf_user_id WHERE NOT u.shelf_public) AS "privateLikes",
        (SELECT count(*)::int FROM shelf_likes WHERE shelf_user_id = ${HUMAN_ID}::uuid) +
        (SELECT count(*)::int FROM shelf_follows WHERE followed_user_id = ${HUMAN_ID}::uuid) AS "humanTargeted"`);
    expect(stats.likes).toBeGreaterThan(50);
    expect(stats.follows).toBeGreaterThan(40);
    expect(stats.selfLikes).toBe(0);
    expect(stats.privateLikes).toBe(0);
    expect(stats.humanTargeted).toBe(0);

    // Tekrar çağrıldığında idempotent kalır (çiftlemez).
    const repeat = await seedBotProfileInteractions(first);
    expect(repeat).toEqual({ likes: 0, follows: 0 });
  });

  it("botlar kendi aralarında süregelen profil etkileşimi (ziyaret, beğeni, takip, raf güncelleme) yürütür", async () => {
    const accounts = await ensureBotPersonas();
    const [beforeViews] = await rows<{ n: number }>(sql`
      SELECT sum(u.shelf_views)::int AS n FROM users u JOIN community_bot_personas bp ON bp.user_id = u.id`);

    const res = await runBotProfileInteraction(accounts, { force: true, now: new Date("2026-12-27T17:35:00Z") });
    expect(res.views).toBeGreaterThanOrEqual(1);
    expect(res.likes + res.follows + res.shelfAdds).toBeGreaterThanOrEqual(1);

    const [afterViews] = await rows<{ n: number }>(sql`
      SELECT sum(u.shelf_views)::int AS n FROM users u JOIN community_bot_personas bp ON bp.user_id = u.id`);
    expect(afterViews.n).toBe(beforeViews.n + res.views);

    // Gerçek kullanıcıya dokunmamış olmalı.
    const [humanHits] = await rows<{ n: number }>(sql`
      SELECT (SELECT count(*)::int FROM shelf_likes WHERE shelf_user_id = ${HUMAN_ID}::uuid) +
             (SELECT count(*)::int FROM shelf_follows WHERE followed_user_id = ${HUMAN_ID}::uuid) AS n`);
    expect(humanHits.n).toBe(0);
  });

  it("ilk kurulumda 5 genel oda, başlıklar ve haber için başlangıç sohbetini bir kez oluşturur", async () => {
    const accounts = await ensureBotPersonas();
    const count1 = await bootstrapInitialChat(accounts);
    const count2 = await bootstrapInitialChat(accounts);
    expect(count1).toBeGreaterThanOrEqual(15);
    expect(count2).toBe(0);

    const rooms = await rows<{ roomKey: string; postCount: number }>(sql`
      SELECT room_key AS "roomKey", post_count AS "postCount" FROM threads WHERE kind = 'room' ORDER BY room_key`);
    expect(rooms).toHaveLength(5);
    for (const r of rooms) expect(r.postCount).toBeGreaterThanOrEqual(3);

    const newsPosts = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM posts WHERE news_id = 1`);
    expect(newsPosts[0].n).toBeGreaterThanOrEqual(1);
  });

  it("gerçek kullanıcının mesajına öncelikli yanıt verir ve kuyruktaki devam mesajını zamanı gelince yayınlar", async () => {
    const [genel] = await rows<{ id: number }>(sql`SELECT id FROM threads WHERE room_key = 'genel'`);
    const [humanPost] = await rows<{ id: number }>(sql`
      INSERT INTO posts (user_id, thread_id, body, created_at, updated_at)
      VALUES (${HUMAN_ID}::uuid, ${genel.id}, 'arkadaşlar yeni başlıyorum ne önerirsiniz?', now(), now())
      RETURNING id`);
    await rows(sql`UPDATE threads SET post_count = post_count + 1, last_post_at = now() WHERE id = ${genel.id} RETURNING id`);

    const res = await runCommunityBotCycle({ force: true, now: new Date("2026-12-27T17:30:00Z") });
    expect(res.ok).toBe(true);
    expect(res.action).toBe("reply_human");
    expect(res.target).toBe(`t${genel.id}`);
    expect(res.posted).toBe(1);

    const replies = await rows<{ body: string; replyTo: number | null }>(sql`
      SELECT body, reply_to AS "replyTo" FROM posts WHERE thread_id = ${genel.id} AND id > ${humanPost.id} ORDER BY id`);
    expect(replies.length).toBeGreaterThanOrEqual(1);
    expect(replies[0].replyTo).toBe(humanPost.id);

    // Kuyrukta devam mesajı/tepkisi varsa 10 dakika ileri alındığında tamamı yayınlanır.
    const drained = await drainBotQueue({ now: new Date("2026-12-27T17:45:00Z"), simulateTyping: false });
    expect(drained).toBeGreaterThanOrEqual(res.queued);
  });

  it("kapalıyken veya günlük tavan dolduğunda otomatik tur sessizce pas geçer", async () => {
    await updateBotSettings({ enabled: false });
    const off = await runCommunityBotCycle({ now: new Date("2026-12-27T18:00:00Z") });
    expect(off.skipped).toBe("disabled");

    await updateBotSettings({ enabled: true, dailyMessageCap: 5, dailyThreadCap: 2 });
    const capped = await runCommunityBotCycle({ now: new Date("2026-12-27T18:00:00Z") });
    expect(capped.skipped).toBe("daily_cap");

    await updateBotSettings({ enabled: true, dailyMessageCap: 40, dailyThreadCap: 2 });
    const ov = await getBotOverview();
    expect(ov.members).toHaveLength(50);
    expect(ov.settings.enabled).toBe(true);
    expect(ov.totalShelfLikes).toBeGreaterThan(50);
    expect(ov.totalShelfFollows).toBeGreaterThan(40);
  });
});
