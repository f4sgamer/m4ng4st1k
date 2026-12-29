/**
 * Mevcut tüm sohbet alanlarına (genel odalar, tartışma başlıkları, çıkış günü başlıkları,
 * seri tartışmaları ve haber sohbetleri) 50 insansı Türk kullanıcıyla organik aktiflik sağlar.
 *
 * - Sunucuda AI yapılandırılmışsa gerçek sohbet geçmişi ve katalog verisiyle doğal Türkçe
 *   Discord akışı üretir; AI yoksa veya kota doluysa katalog verisine dayalı yerleşik
 *   diyalog motoruna düşer.
 * - Mesajlar tek seferde yığılmaz: çoklu paslaşmalar 35 sn – 4 dk arası gecikmelerle
 *   `community_bot_queue` üzerinden yazıyor göstergesiyle yayınlanır.
 */
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { COVER } from "@/db/queries";
import { getAiConfig } from "./ai-config";
import { callAiModel, extractJsonObject } from "./ai-providers";
import { isHere, publish, typing } from "./chat-bus";
import { ensureRooms, targetState, type Target } from "./chat";
import { isEmoji, mentions, snippet, type Media } from "./chat-shared";
import { createThread } from "./community";
import { notify } from "./notify";
import { formatPrice, volumeShort } from "./text";
import {
  BOT_BY_KEY,
  BOT_PERSONAS,
  isPersonaActiveAt,
  isValidSticker,
  istanbulHour,
  sanitizeBotText,
  sanitizeBotTitle,
  toAsciiTurkish,
  type BotPersona,
  type RoomKey,
} from "./community-bots-personas";

export type BotAccount = {
  userId: string;
  key: string;
  handle: string;
  persona: BotPersona;
  lastSpokeAt: string | null;
};

export type BotSettings = {
  enabled: boolean;
  dailyMessageCap: number;
  dailyThreadCap: number;
  bootstrappedAt: string | null;
  lastRunAt: string | null;
  lastSummary: string | null;
};

export type BotOverview = {
  settings: BotSettings;
  aiReady: boolean;
  aiLabel: string;
  todayMessages: number;
  todayThreads: number;
  pendingQueue: number;
  totalShelfLikes: number;
  totalShelfFollows: number;
  members: {
    key: string;
    handle: string;
    summary: string;
    shelfPublic: boolean;
    posts: number;
    threads: number;
    likes: number;
    followers: number;
    views: number;
    lastSpokeAt: string | null;
  }[];
};

export type BotCycleResult = {
  ok: boolean;
  skipped?: string;
  action?: "reply_human" | "dialogue" | "single" | "new_thread" | "reaction" | "profile" | "bootstrap";
  engine?: "ai" | "builtin";
  target?: string;
  posted: number;
  queued: number;
  summary: string;
};

export type BotProfileInteractionResult = {
  views: number;
  likes: number;
  follows: number;
  shelfAdds: number;
  summary: string;
};

type CatalogSeries = {
  id: number;
  slug: string;
  title: string;
  publisher: string;
  genres: string[];
  volumes: number;
  cover: string | null;
  animeNote: string | null;
};

type CatalogDeal = {
  seriesId: number;
  seriesSlug: string;
  seriesTitle: string;
  volumeSlug: string;
  volumeNumber: number;
  volumeLabel: string | null;
  publisher: string;
  storeName: string;
  price: number;
  listPrice: number | null;
  cover: string | null;
};

type ChatSpace = {
  target: Target;
  kind: "room" | "discussion" | "release" | "question" | "club" | "news";
  roomKey: RoomKey | null;
  title: string;
  seriesId: number | null;
  seriesTitle: string | null;
  postCount: number;
  lastAt: number;
  lastByBot: boolean;
  lastHumanAt: number | null;
  lastPostId: number | null;
};

type RecentPost = {
  id: number;
  handle: string;
  body: string;
  isBot: boolean;
  at: number;
};

const pick = <T,>(arr: readonly T[], rng = Math.random): T => arr[Math.floor(rng() * arr.length)];
const randInt = (min: number, max: number, rng = Math.random) => min + Math.floor(rng() * (max - min + 1));
const shuffle = <T,>(arr: readonly T[], rng = Math.random): T[] => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};
const normCmp = (s: string) => s.toLocaleLowerCase("tr").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Gerçek PostgreSQL (postgres-js) ve PGlite'ta ortak çalışan tip-güvenli zaman damgası ifadesi. */
const pgTs = (d: Date) => sql`to_timestamp(${d.getTime() / 1000}::float8)`;

/* ---------- Ayarlar ve 50 kullanıcı kurulumu ---------- */

export async function getBotSettings(): Promise<BotSettings> {
  await rows(sql`INSERT INTO community_bot_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING RETURNING id`);
  const [r] = await rows<BotSettings>(sql`
    SELECT enabled,
           daily_message_cap AS "dailyMessageCap",
           daily_thread_cap AS "dailyThreadCap",
           bootstrapped_at::text AS "bootstrappedAt",
           last_run_at::text AS "lastRunAt",
           last_summary AS "lastSummary"
    FROM community_bot_settings WHERE id = 1`);
  return r ?? { enabled: true, dailyMessageCap: 40, dailyThreadCap: 2, bootstrappedAt: null, lastRunAt: null, lastSummary: null };
}

export async function updateBotSettings(patch: { enabled?: boolean; dailyMessageCap?: number; dailyThreadCap?: number }) {
  await getBotSettings();
  const cap = patch.dailyMessageCap !== undefined ? Math.min(120, Math.max(5, Math.round(patch.dailyMessageCap))) : undefined;
  const tcap = patch.dailyThreadCap !== undefined ? Math.min(8, Math.max(0, Math.round(patch.dailyThreadCap))) : undefined;
  await rows(sql`
    UPDATE community_bot_settings SET
      enabled = COALESCE(${patch.enabled ?? null}::boolean, enabled),
      daily_message_cap = COALESCE(${cap ?? null}::int, daily_message_cap),
      daily_thread_cap = COALESCE(${tcap ?? null}::int, daily_thread_cap),
      updated_at = now()
    WHERE id = 1 RETURNING id`);
}

/** 50 insansı kullanıcıyı, raf tercihlerini ve örnek koleksiyonlarını idempotent kurar. */
export async function ensureBotPersonas(): Promise<BotAccount[]> {
  await ensureRooms();
  await getBotSettings();

  const existing = await rows<{ userId: string; key: string; handle: string; lastSpokeAt: string | null }>(sql`
    SELECT bp.user_id AS "userId", bp.persona_key AS key, u.handle, bp.last_spoke_at::text AS "lastSpokeAt"
    FROM community_bot_personas bp JOIN users u ON u.id = bp.user_id`);
  const byKey = new Map(existing.map((e) => [e.key, e]));

  const out: BotAccount[] = [];
  for (const p of BOT_PERSONAS) {
    const prefs = JSON.stringify({
      theme: p.shelfTheme,
      group: "tur",
      sort: "alfabe",
      view: "sirt",
      decor: true,
      ambient: true,
      title: p.shelfTitle,
      bio: p.shelfBio,
      pinned: [],
      goal: p.shelfPublic ? 24 : 0,
    });

    const found = byKey.get(p.key);
    if (found && found.handle) {
      let currentHandle = found.handle;
      // Persona kullanıcı adı değiştiyse mevcut hesabı yeni kullanıcı adına güvenle senkronla.
      if (currentHandle !== p.handle) {
        const taken = await rows<{ id: string }>(sql`SELECT id FROM users WHERE handle = ${p.handle} AND id <> ${found.userId}::uuid LIMIT 1`);
        if (!taken.length) {
          await rows(sql`UPDATE users SET handle = ${p.handle}, shelf_prefs = ${prefs}::jsonb WHERE id = ${found.userId}::uuid RETURNING id`);
          currentHandle = p.handle;
        }
      }
      out.push({ userId: found.userId, key: p.key, handle: currentHandle, persona: p, lastSpokeAt: found.lastSpokeAt });
      continue;
    }

    // E-posta zaten varsa onu bağla; yoksa yeni kullanıcı aç (handle çakışmasına karşı güvenli).
    let [u] = await rows<{ id: string; handle: string | null }>(sql`SELECT id, handle FROM users WHERE email = ${p.email} LIMIT 1`);
    let chosenHandle = u?.handle ?? p.handle;
    if (!u) {
      const taken = await rows<{ id: string }>(sql`SELECT id FROM users WHERE handle = ${chosenHandle} LIMIT 1`);
      if (taken.length) chosenHandle = `${p.handle.slice(0, 20)}tr`;
      const [inserted] = await rows<{ id: string; handle: string }>(sql`
        INSERT INTO users (email, password_hash, role, email_verified_at, handle, shelf_public, shelf_prefs, wishlist_digest, created_at)
        VALUES (${p.email}, NULL, 'user', NULL, ${chosenHandle}, ${p.shelfPublic}, ${prefs}::jsonb, false, now() - (${p.accountAgeDays}::int * interval '1 day'))
        ON CONFLICT (email) DO UPDATE SET handle = COALESCE(users.handle, EXCLUDED.handle)
        RETURNING id, handle`);
      u = inserted;
      chosenHandle = inserted.handle;
    }

    await rows(sql`
      INSERT INTO community_bot_personas (user_id, persona_key)
      VALUES (${u.id}, ${p.key})
      ON CONFLICT (persona_key) DO NOTHING RETURNING user_id`);

    out.push({ userId: u.id, key: p.key, handle: chosenHandle, persona: p, lastSpokeAt: null });
  }

  // Kitaplığı boş olan botlara katalogdan ilgisine göre gerçek ciltler ekle (raf ve "own" rozeti için).
  await seedBotShelves(out);
  // Botlar kendi aralarında başlangıç raf beğenisi, takip ve ziyaret etkileşimini idempotent kurar.
  await seedBotProfileInteractions(out);
  return out;
}

async function seedBotShelves(accounts: BotAccount[]) {
  if (!accounts.length) return;
  const counts = await rows<{ userId: string; n: number }>(sql`
    SELECT user_id AS "userId", count(*)::int AS n FROM collection_items
    WHERE user_id IN (${sql.join(accounts.map((a) => sql`${a.userId}::uuid`), sql`, `)})
    GROUP BY user_id`);
  const hasItems = new Set(counts.filter((c) => c.n > 0).map((c) => c.userId));
  const empty = accounts.filter((a) => !hasItems.has(a.userId));
  if (!empty.length) return;

  const catalog = await rows<{ seriesId: number; genres: string[] | null; vols: number[] }>(sql`
    SELECT s.id AS "seriesId",
           (SELECT array_agg(g.name) FROM series_genres sg JOIN genres g ON g.id = sg.genre_id WHERE sg.series_id = s.id) AS genres,
           (SELECT (array_agg(v.id ORDER BY v.number))[1:6] FROM volumes v WHERE v.series_id = s.id AND NOT v.is_set) AS vols
    FROM series s
    WHERE EXISTS (SELECT 1 FROM volumes v WHERE v.series_id = s.id AND NOT v.is_set)
    ORDER BY s.popularity DESC, s.id ASC LIMIT 40`);
  if (!catalog.length) return;

  const tuples: ReturnType<typeof sql>[] = [];
  for (let idx = 0; idx < empty.length; idx++) {
    const acc = empty[idx];
    const wants = new Set(acc.persona.favoriteGenres.map((g) => g.toLowerCase()));
    const scored = catalog
      .map((c, i) => {
        const match = (c.genres ?? []).filter((g) => wants.has(g.toLowerCase())).length;
        // Her bot aynı serileri almasın diye deterministik dağıtım ekle
        return { ...c, score: match * 10 + ((i * 7 + idx * 13) % 9) };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 3 + (idx % 3));

    for (const sItem of scored) {
      const take = (sItem.vols ?? []).slice(0, 2 + ((idx + sItem.seriesId) % 3));
      for (let vi = 0; vi < take.length; vi++) {
        const read = vi < take.length - 1 || idx % 2 === 0;
        const daysAgo = Math.max(2, acc.persona.accountAgeDays - vi * 7 - (idx % 10) * 2);
        tuples.push(sql`(${acc.userId}::uuid, ${take[vi]}, ${read}, now() - (${daysAgo}::int * interval '1 day'))`);
      }
    }
  }
  if (tuples.length) {
    await rows(sql`
      INSERT INTO collection_items (user_id, volume_id, read, created_at)
      VALUES ${sql.join(tuples, sql`, `)}
      ON CONFLICT DO NOTHING RETURNING volume_id`);
  }
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function personaAffinity(actor: BotPersona, target: BotPersona): number {
  const actorGenres = new Set(actor.favoriteGenres.map((g) => g.toLowerCase()));
  const sharedGenres = target.favoriteGenres.filter((g) => actorGenres.has(g.toLowerCase())).length;
  const actorRooms = new Set(actor.favoriteRooms);
  const sharedRooms = target.favoriteRooms.filter((r) => actorRooms.has(r)).length;
  return sharedGenres * 3 + sharedRooms * 1.5;
}

/**
 * Botlar arası başlangıç profil etkileşimlerini (raf beğenisi, raf takibi ve raf ziyareti)
 * tür/oda yakınlığına ve hesap yaşına göre doğal bir dağılımla tek seferlik kurar.
 * Yalnızca bot -> herkese açık bot rafı yönündedir; gerçek üyelere dokunmaz.
 */
export async function seedBotProfileInteractions(accounts: BotAccount[]): Promise<{ likes: number; follows: number }> {
  const publicTargets = accounts.filter((a) => a.persona.shelfPublic);
  if (accounts.length < 2 || publicTargets.length < 2) return { likes: 0, follows: 0 };

  const [existing] = await rows<{ n: number }>(sql`
    SELECT count(*)::int AS n
    FROM shelf_likes l
    JOIN community_bot_personas a ON a.user_id = l.user_id
    JOIN community_bot_personas b ON b.user_id = l.shelf_user_id`);
  if ((existing?.n ?? 0) > 0) return { likes: 0, follows: 0 };

  // Doğal güç-yasası (power-law) popülerlik ağırlığı: bazı raflar öne çıksın, hepsi aynı sayıda kalmasın.
  const targetPop = new Map<string, number>();
  for (const t of publicTargets) {
    const h = hashStr(`pop:${t.key}`) % 100;
    const tier = h > 82 ? 9.5 : h > 55 ? 5.2 : h > 25 ? 2.2 : 0.4;
    const ageBonus = Math.min(4, t.persona.accountAgeDays / 40);
    targetPop.set(t.userId, tier + ageBonus);
  }

  const likeTuples: ReturnType<typeof sql>[] = [];
  const followTuples: ReturnType<typeof sql>[] = [];
  const likesPerTarget = new Map<string, number>();
  const followsPerTarget = new Map<string, number>();

  for (const actor of accounts) {
    const candidates = publicTargets.filter((t) => t.userId !== actor.userId);
    const likeQuota = Math.min(candidates.length, 3 + (hashStr(`lq:${actor.key}`) % 7));
    const followQuota = Math.min(candidates.length, 2 + (hashStr(`fq:${actor.key}`) % 6));

    const likeRanked = candidates
      .map((t) => ({
        t,
        score:
          personaAffinity(actor.persona, t.persona) +
          (targetPop.get(t.userId) ?? 0) +
          ((hashStr(`lk:${actor.key}:${t.key}`) % 100) / 14),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, likeQuota);

    for (const { t } of likeRanked) {
      const maxDays = Math.max(2, Math.min(actor.persona.accountAgeDays, t.persona.accountAgeDays, 75));
      const daysAgo = 1 + (hashStr(`lt:${actor.key}:${t.key}`) % maxDays);
      likeTuples.push(sql`(${actor.userId}::uuid, ${t.userId}::uuid, now() - (${daysAgo}::int * interval '1 day'))`);
      likesPerTarget.set(t.userId, (likesPerTarget.get(t.userId) ?? 0) + 1);
    }

    const followRanked = candidates
      .map((t) => ({
        t,
        score:
          personaAffinity(actor.persona, t.persona) +
          (targetPop.get(t.userId) ?? 0) * 0.92 +
          ((hashStr(`fl:${actor.key}:${t.key}`) % 100) / 12),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, followQuota);

    for (const { t } of followRanked) {
      const maxDays = Math.max(2, Math.min(actor.persona.accountAgeDays, t.persona.accountAgeDays, 75));
      const daysAgo = 1 + (hashStr(`ft:${actor.key}:${t.key}`) % maxDays);
      followTuples.push(sql`(${actor.userId}::uuid, ${t.userId}::uuid, now() - (${daysAgo}::int * interval '1 day'))`);
      followsPerTarget.set(t.userId, (followsPerTarget.get(t.userId) ?? 0) + 1);
    }
  }

  let likes = 0;
  let follows = 0;
  if (likeTuples.length) {
    const ins = await rows<{ u: string }>(sql`
      INSERT INTO shelf_likes (user_id, shelf_user_id, created_at)
      VALUES ${sql.join(likeTuples, sql`, `)}
      ON CONFLICT DO NOTHING RETURNING user_id AS u`);
    likes = ins.length;
  }
  if (followTuples.length) {
    const ins = await rows<{ u: string }>(sql`
      INSERT INTO shelf_follows (follower_id, followed_user_id, created_at)
      VALUES ${sql.join(followTuples, sql`, `)}
      ON CONFLICT DO NOTHING RETURNING follower_id AS u`);
    follows = ins.length;
  }

  for (const t of publicTargets) {
    const lc = likesPerTarget.get(t.userId) ?? 0;
    const fc = followsPerTarget.get(t.userId) ?? 0;
    const visits = lc * 4 + fc * 3 + Math.round(t.persona.accountAgeDays / 4) + 10 + (hashStr(`vw:${t.key}`) % 26);
    await rows(sql`UPDATE users SET shelf_views = shelf_views + ${visits} WHERE id = ${t.userId}::uuid RETURNING id`);
  }

  return { likes, follows };
}

/**
 * Botlar arası süregelen organik profil etkileşimi:
 * aktif botlar birbirlerinin herkese açık raflarını gezer (görüntülenme), beğenir, takip eder
 * ve zaman zaman kendi rafına katalogdan yeni cilt ekleyerek "Son güncellenen" akışını canlı tutar.
 */
export async function runBotProfileInteraction(
  accounts: BotAccount[],
  opts: { now?: Date; hour?: number; force?: boolean } = {},
): Promise<BotProfileInteractionResult> {
  const now = opts.now ?? new Date();
  const hour = opts.hour ?? istanbulHour(now);
  const force = Boolean(opts.force);
  const publicTargets = accounts.filter((a) => a.persona.shelfPublic);
  if (accounts.length < 2 || publicTargets.length < 2) {
    return { views: 0, likes: 0, follows: 0, shelfAdds: 0, summary: "Etkileşim için yeterli açık bot rafı yok." };
  }

  const awake = accounts.filter((a) => isPersonaActiveAt(a.persona, hour));
  const actorPool = awake.length >= 2 ? awake : accounts;
  const actors = shuffle(actorPool).slice(0, force ? 2 : randInt(1, 2));

  let views = 0;
  let likes = 0;
  let follows = 0;
  let shelfAdds = 0;
  const notes: string[] = [];
  const atSql = pgTs(now);

  for (const actor of actors) {
    const [existingLikes, existingFollows] = await Promise.all([
      rows<{ id: string }>(sql`SELECT shelf_user_id AS id FROM shelf_likes WHERE user_id = ${actor.userId}::uuid`),
      rows<{ id: string }>(sql`SELECT followed_user_id AS id FROM shelf_follows WHERE follower_id = ${actor.userId}::uuid`),
    ]);
    const likedSet = new Set(existingLikes.map((r) => r.id));
    const followedSet = new Set(existingFollows.map((r) => r.id));

    const candidates = publicTargets.filter((t) => t.userId !== actor.userId);
    if (!candidates.length) continue;

    // Henüz beğenilmemiş/takip edilmemiş ve tür olarak uyumlu raflara öncelik ver.
    const scored = candidates.map((t) => {
      const novelBonus = (!likedSet.has(t.userId) ? 4 : 0) + (!followedSet.has(t.userId) ? 3 : 0);
      const aff = personaAffinity(actor.persona, t.persona);
      return { t, score: (novelBonus + aff + 1) * (0.4 + Math.random()) };
    });
    const target = scored.sort((a, b) => b.score - a.score)[0].t;

    await rows(sql`UPDATE users SET shelf_views = shelf_views + 1 WHERE id = ${target.userId}::uuid RETURNING id`);
    views++;

    const did: string[] = [];
    if (!likedSet.has(target.userId) && (force || Math.random() < 0.72)) {
      const ins = await rows<{ u: string }>(sql`
        INSERT INTO shelf_likes (user_id, shelf_user_id, created_at)
        VALUES (${actor.userId}::uuid, ${target.userId}::uuid, ${atSql})
        ON CONFLICT DO NOTHING RETURNING user_id AS u`);
      if (ins.length) {
        likes++;
        did.push("beğendi");
      }
    }
    if (!followedSet.has(target.userId) && (force || Math.random() < 0.52)) {
      const ins = await rows<{ u: string }>(sql`
        INSERT INTO shelf_follows (follower_id, followed_user_id, created_at)
        VALUES (${actor.userId}::uuid, ${target.userId}::uuid, ${atSql})
        ON CONFLICT DO NOTHING RETURNING follower_id AS u`);
      if (ins.length) {
        follows++;
        did.push("takip etti");
      }
    }

    if (did.length) notes.push(`@${actor.handle} → @${target.handle} rafını ${did.join(" ve ")}`);
    else notes.push(`@${actor.handle} → @${target.handle} rafını gezdi`);
  }

  // Zaman zaman açık raflı bir bot rafına katalogdan 1 yeni cilt eklesin (Son güncellenen + Takip akışı canlı kalsın).
  if (force || Math.random() < 0.35) {
    const awakePublic = publicTargets.filter((a) => isPersonaActiveAt(a.persona, hour));
    const updater = pick(awakePublic.length ? awakePublic : publicTargets);
    const [ownCnt] = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM collection_items WHERE user_id = ${updater.userId}::uuid`);
    if ((ownCnt?.n ?? 0) < 45) {
      // Önce zaten topladığı bir serinin sıradaki cildini ara; yoksa popüler bir seriden 1. cilt seç.
      const [nextVol] = await rows<{ id: number; title: string; number: number }>(sql`
        SELECT v.id, s.title, v.number
        FROM volumes v
        JOIN series s ON s.id = v.series_id
        WHERE NOT v.is_set
          AND NOT EXISTS (SELECT 1 FROM collection_items c WHERE c.user_id = ${updater.userId}::uuid AND c.volume_id = v.id)
        ORDER BY
          EXISTS (
            SELECT 1 FROM collection_items c2 JOIN volumes v2 ON v2.id = c2.volume_id
            WHERE c2.user_id = ${updater.userId}::uuid AND v2.series_id = v.series_id
          ) DESC,
          v.number ASC,
          s.popularity DESC
        LIMIT 1`);
      if (nextVol) {
        const ins = await rows<{ v: number }>(sql`
          INSERT INTO collection_items (user_id, volume_id, read, created_at)
          VALUES (${updater.userId}::uuid, ${nextVol.id}, ${Math.random() < 0.6}, ${atSql})
          ON CONFLICT DO NOTHING RETURNING volume_id AS v`);
        if (ins.length) {
          shelfAdds++;
          notes.push(`@${updater.handle} rafına ${nextVol.title} #${nextVol.number} ekledi`);
        }
      }
    }
  }

  const summary = `Profil etkileşimi: ${notes.join(" · ")}`;
  return { views, likes, follows, shelfAdds, summary };
}

/* ---------- Düşük seviye gönderim / tepki yardımcıları ---------- */

async function postAsBot(opts: {
  account: BotAccount;
  target: Target;
  body: string;
  replyTo?: number | null;
  media?: Media[] | null;
  createdAt?: Date;
  emitLive?: boolean;
}): Promise<number | null> {
  const sanitized = sanitizeBotText(opts.body, 500);
  const clean = sanitized && opts.account.persona.asciiKeyboard ? toAsciiTurkish(sanitized) : sanitized;
  const media = opts.media?.length ? opts.media : null;
  if (!clean && !media) return null;

  const state = await targetState(opts.target, false);
  if (!state || state.locked) return null;

  const at = opts.createdAt ?? new Date();
  const atSql = pgTs(at);
  let quoted: { id: number; userId: string } | null = null;
  if (opts.replyTo) {
    const col = opts.target.kind === "t" ? sql`p.thread_id = ${opts.target.id}` : sql`p.news_id = ${opts.target.id}`;
    [quoted] = await rows<{ id: number; userId: string }>(sql`
      SELECT p.id, p.user_id AS "userId" FROM posts p WHERE p.id = ${opts.replyTo} AND ${col} AND NOT p.hidden`);
    quoted ??= null;
  }

  const [p] = await rows<{ id: number }>(sql`
    INSERT INTO posts (user_id, thread_id, news_id, body, reply_to, media, created_at, updated_at)
    VALUES (${opts.account.userId}::uuid,
            ${opts.target.kind === "t" ? opts.target.id : null}::int,
            ${opts.target.kind === "n" ? opts.target.id : null}::int,
            ${clean ?? ""},
            ${quoted?.id ?? null}::int,
            ${media ? JSON.stringify(media) : null}::jsonb,
            ${atSql},
            ${atSql})
    RETURNING id`);

  if (opts.target.kind === "t") {
    await rows(sql`
      UPDATE threads SET post_count = post_count + 1, last_post_at = GREATEST(last_post_at, ${atSql})
      WHERE id = ${opts.target.id} RETURNING id`);
    await rows(sql`
      INSERT INTO thread_reads (user_id, thread_id, last_post_id, updated_at)
      VALUES (${opts.account.userId}::uuid, ${opts.target.id}, ${p.id}, ${atSql})
      ON CONFLICT (user_id, thread_id) DO UPDATE SET last_post_id = GREATEST(thread_reads.last_post_id, EXCLUDED.last_post_id), updated_at = ${atSql}
      RETURNING thread_id`);
  }

  await rows(sql`
    UPDATE community_bot_personas SET last_spoke_at = GREATEST(COALESCE(last_spoke_at, ${atSql}), ${atSql})
    WHERE user_id = ${opts.account.userId}::uuid RETURNING user_id`);

  if (opts.emitLive !== false) {
    publish(opts.target.key);
    // Gerçek bir kullanıcı etiketlendiyse ya da mesajı alıntılandıysa doğal bildirim gitsin (botlara gitmez).
    await notifyHumansForBotPost(opts.account, opts.target, state, p.id, clean ?? "", media, quoted?.userId ?? null);
  }
  return p.id;
}

async function notifyHumansForBotPost(
  acc: BotAccount,
  target: Target,
  state: NonNullable<Awaited<ReturnType<typeof targetState>>>,
  postId: number,
  body: string,
  media: Media[] | null,
  quotedUserId: string | null,
) {
  const preview = snippet(body, media, null, 80);
  const href = `${state.href}#yorum-${postId}`;
  const done = new Set<string>([acc.userId]);
  const tellHuman = async (uid: string, kind: "mention" | "quote" | "reply_thread", text: string, link: string) => {
    if (done.has(uid)) return;
    done.add(uid);
    const [isBot] = await rows<{ x: number }>(sql`SELECT 1 AS x FROM community_bot_personas WHERE user_id = ${uid}::uuid`);
    if (isBot) return;
    if (!isHere(target.key, uid)) await notify(uid, kind, text, link, { actorId: acc.userId });
  };

  const tags = mentions(body);
  if (tags.length) {
    const hit = await rows<{ id: string }>(sql`SELECT id FROM users WHERE handle IN (${sql.join(tags.map((h) => sql`${h}`), sql`, `)})`);
    for (const u of hit) await tellHuman(u.id, "mention", `@${acc.handle} seni etiketledi: "${preview}"`, href);
  }
  if (quotedUserId) await tellHuman(quotedUserId, "quote", `@${acc.handle} mesajını alıntıladı: "${preview}"`, href);
  if (state.kind !== "room" && state.ownerId) {
    await tellHuman(state.ownerId, "reply_thread", `"${state.title}" sohbetinde yeni mesaj var`, state.href);
  }
}

async function reactAsBot(opts: { userId: string; postId: number; emoji: string; targetKey: string; emitLive?: boolean }): Promise<boolean> {
  if (!isEmoji(opts.emoji)) return false;
  const [p] = await rows<{ id: number }>(sql`SELECT id FROM posts WHERE id = ${opts.postId} AND NOT hidden`);
  if (!p) return false;
  const ins = await rows<{ postId: number }>(sql`
    INSERT INTO post_reactions (post_id, user_id, emoji)
    VALUES (${opts.postId}, ${opts.userId}::uuid, ${opts.emoji})
    ON CONFLICT DO NOTHING RETURNING post_id AS "postId"`);
  if (!ins.length) return false;
  await rows(sql`UPDATE posts SET updated_at = now() WHERE id = ${opts.postId} RETURNING id`);
  if (opts.emitLive !== false) publish(opts.targetKey);
  return true;
}

async function enqueueStep(opts: {
  personaUserId: string;
  target: Target;
  body?: string;
  replyToPostId?: number | null;
  media?: Media[] | null;
  reactionPostId?: number | null;
  reactionEmoji?: string | null;
  runAfter: Date;
}) {
  await rows(sql`
    INSERT INTO community_bot_queue (persona_user_id, target_kind, target_id, body, reply_to_post_id, media, reaction_post_id, reaction_emoji, run_after)
    VALUES (${opts.personaUserId}::uuid, ${opts.target.kind}, ${opts.target.id}, ${opts.body ?? ""},
            ${opts.replyToPostId ?? null}::int, ${opts.media?.length ? JSON.stringify(opts.media) : null}::jsonb,
            ${opts.reactionPostId ?? null}::int, ${opts.reactionEmoji ?? null}::text, ${pgTs(opts.runAfter)})
    RETURNING id`);
}

/** Zamanı gelen kuyruk öğelerini (yazıyor göstergesiyle) yayınlar. */
export async function drainBotQueue(opts: { now?: Date; simulateTyping?: boolean } = {}): Promise<number> {
  const now = opts.now ?? new Date();
  const nowSql = pgTs(now);
  const simulateTyping = opts.simulateTyping ?? !process.env.VITEST;

  // Atomik sahiplenme: iki eşzamanlı çağrı aynı satırı işlemez.
  const due = await rows<{
    id: number;
    personaUserId: string;
    personaKey: string;
    handle: string;
    targetKind: "t" | "n";
    targetId: number;
    body: string;
    replyToPostId: number | null;
    media: Media[] | null;
    reactionPostId: number | null;
    reactionEmoji: string | null;
  }>(sql`
    WITH picked AS (
      SELECT id FROM community_bot_queue
      WHERE sent_at IS NULL AND run_after <= ${nowSql}
      ORDER BY run_after ASC LIMIT 3
      FOR UPDATE SKIP LOCKED
    ),
    claimed AS (
      UPDATE community_bot_queue q SET sent_at = ${nowSql}
      FROM picked WHERE q.id = picked.id
      RETURNING q.*
    )
    SELECT c.id, c.persona_user_id AS "personaUserId", bp.persona_key AS "personaKey", u.handle,
           c.target_kind AS "targetKind", c.target_id AS "targetId", c.body,
           c.reply_to_post_id AS "replyToPostId", c.media,
           c.reaction_post_id AS "reactionPostId", c.reaction_emoji AS "reactionEmoji"
    FROM claimed c
    JOIN community_bot_personas bp ON bp.user_id = c.persona_user_id
    JOIN users u ON u.id = c.persona_user_id
    ORDER BY c.run_after ASC`);

  let sent = 0;
  for (const item of due) {
    const key = `${item.targetKind}${item.targetId}`;
    const target: Target = { key, kind: item.targetKind, id: item.targetId };
    if (item.reactionPostId && item.reactionEmoji) {
      if (await reactAsBot({ userId: item.personaUserId, postId: item.reactionPostId, emoji: item.reactionEmoji, targetKey: key })) {
        sent++;
      }
      continue;
    }
    const persona = BOT_BY_KEY.get(item.personaKey);
    if (!persona || !item.handle) continue;
    if (simulateTyping) {
      typing(key, item.handle);
      await new Promise((r) => setTimeout(r, randInt(1600, 3400)));
    }
    const postedId = await postAsBot({
      account: { userId: item.personaUserId, key: item.personaKey, handle: item.handle, persona, lastSpokeAt: null },
      target,
      body: item.body,
      replyTo: item.replyToPostId,
      media: item.media,
    });
    if (postedId) sent++;
  }

  // Eski tamamlanmış kuyruk satırlarını hafifçe temizle.
  if (sent > 0) {
    await rows(sql`DELETE FROM community_bot_queue WHERE sent_at IS NOT NULL AND sent_at < now() - interval '7 days' RETURNING id`);
  }
  return sent;
}

/* ---------- Bağlam toplama (katalog, odalar, başlıklar, haberler) ---------- */

async function loadCatalog(): Promise<{ series: CatalogSeries[]; deals: CatalogDeal[]; recentNews: { id: number; title: string; source: string }[] }> {
  const [seriesList, deals, recentNews] = await Promise.all([
    rows<CatalogSeries>(sql`
      SELECT s.id, s.slug, s.title, pb.name AS publisher, s.anime_note AS "animeNote",
             coalesce((SELECT array_agg(g.name) FROM series_genres sg JOIN genres g ON g.id = sg.genre_id WHERE sg.series_id = s.id), '{}') AS genres,
             (SELECT count(*)::int FROM volumes v WHERE v.series_id = s.id AND NOT v.is_set) AS volumes,
             (SELECT ${COVER} FROM volumes v WHERE v.series_id = s.id AND ${COVER} IS NOT NULL ORDER BY v.number LIMIT 1) AS cover
      FROM series s JOIN publishers pb ON pb.id = s.publisher_id
      ORDER BY s.popularity DESC, s.id ASC LIMIT 30`),
    rows<CatalogDeal>(sql`
      SELECT s.id AS "seriesId", s.slug AS "seriesSlug", s.title AS "seriesTitle",
             v.slug AS "volumeSlug", v.number AS "volumeNumber", v.label AS "volumeLabel",
             pb.name AS publisher, st.name AS "storeName", l.price, l.list_price AS "listPrice",
             ${COVER} AS cover
      FROM listings l
      JOIN volumes v ON v.id = l.volume_id
      JOIN series s ON s.id = v.series_id
      JOIN publishers pb ON pb.id = s.publisher_id
      JOIN stores st ON st.id = l.store_id
      WHERE l.in_stock AND l.list_price IS NOT NULL AND l.list_price > l.price
        AND (l.list_price - l.price) * 100 / l.list_price >= 18
      ORDER BY ((l.list_price - l.price)::float / l.list_price) DESC, s.popularity DESC
      LIMIT 15`),
    rows<{ id: number; title: string; source: string }>(sql`
      SELECT id, title, source FROM news_items
      ORDER BY published_at DESC LIMIT 8`),
  ]);
  return { series: seriesList, deals, recentNews };
}

async function loadChatSpaces(): Promise<ChatSpace[]> {
  const [threadRows, newsRows] = await Promise.all([
    rows<{
      id: number; kind: string; roomKey: string | null; title: string; seriesId: number | null; seriesTitle: string | null;
      postCount: number; lastAt: number; lastByBot: boolean; lastHumanAt: number | null; lastPostId: number | null;
    }>(sql`
      SELECT t.id, t.kind, t.room_key AS "roomKey", t.title, t.series_id AS "seriesId", s.title AS "seriesTitle",
             t.post_count AS "postCount",
             (extract(epoch FROM t.last_post_at) * 1000)::float8 AS "lastAt",
             coalesce(lp.is_bot, false) AS "lastByBot",
             (SELECT (extract(epoch FROM max(p2.created_at)) * 1000)::float8
              FROM posts p2 WHERE p2.thread_id = t.id AND NOT p2.hidden
                AND NOT EXISTS (SELECT 1 FROM community_bot_personas bp WHERE bp.user_id = p2.user_id)) AS "lastHumanAt",
             lp.id AS "lastPostId"
      FROM threads t
      LEFT JOIN series s ON s.id = t.series_id
      LEFT JOIN LATERAL (
        SELECT p.id, EXISTS (SELECT 1 FROM community_bot_personas bp WHERE bp.user_id = p.user_id) AS is_bot
        FROM posts p WHERE p.thread_id = t.id AND NOT p.hidden ORDER BY p.id DESC LIMIT 1
      ) lp ON true
      WHERE NOT t.hidden AND NOT t.locked
        AND (t.kind = 'room' OR t.pinned OR t.created_at > now() - interval '30 days' OR t.last_post_at > now() - interval '21 days')
      ORDER BY (t.kind = 'room') DESC, t.last_post_at DESC LIMIT 35`),
    rows<{
      id: number; title: string; postCount: number; lastAt: number; lastByBot: boolean; lastHumanAt: number | null; lastPostId: number | null;
    }>(sql`
      SELECT n.id, n.title,
             (SELECT count(*)::int FROM posts p WHERE p.news_id = n.id AND NOT p.hidden) AS "postCount",
             coalesce((SELECT (extract(epoch FROM max(p.created_at)) * 1000)::float8 FROM posts p WHERE p.news_id = n.id AND NOT p.hidden),
                      (extract(epoch FROM n.published_at) * 1000)::float8) AS "lastAt",
             coalesce(lp.is_bot, false) AS "lastByBot",
             (SELECT (extract(epoch FROM max(p2.created_at)) * 1000)::float8
              FROM posts p2 WHERE p2.news_id = n.id AND NOT p2.hidden
                AND NOT EXISTS (SELECT 1 FROM community_bot_personas bp WHERE bp.user_id = p2.user_id)) AS "lastHumanAt",
             lp.id AS "lastPostId"
      FROM news_items n
      LEFT JOIN LATERAL (
        SELECT p.id, EXISTS (SELECT 1 FROM community_bot_personas bp WHERE bp.user_id = p.user_id) AS is_bot
        FROM posts p WHERE p.news_id = n.id AND NOT p.hidden ORDER BY p.id DESC LIMIT 1
      ) lp ON true
      ORDER BY n.published_at DESC LIMIT 8`),
  ]);

  const out: ChatSpace[] = [];
  for (const t of threadRows) {
    out.push({
      target: { key: `t${t.id}`, kind: "t", id: t.id },
      kind: (["room", "discussion", "release", "question", "club"].includes(t.kind) ? t.kind : "discussion") as ChatSpace["kind"],
      roomKey: (t.roomKey as RoomKey | null) ?? null,
      title: t.title,
      seriesId: t.seriesId,
      seriesTitle: t.seriesTitle,
      postCount: t.postCount,
      lastAt: Math.round(t.lastAt),
      lastByBot: t.lastByBot,
      lastHumanAt: t.lastHumanAt ? Math.round(t.lastHumanAt) : null,
      lastPostId: t.lastPostId,
    });
  }
  for (const n of newsRows) {
    out.push({
      target: { key: `n${n.id}`, kind: "n", id: n.id },
      kind: "news",
      roomKey: null,
      title: n.title,
      seriesId: null,
      seriesTitle: null,
      postCount: n.postCount,
      lastAt: Math.round(n.lastAt),
      lastByBot: n.lastByBot,
      lastHumanAt: n.lastHumanAt ? Math.round(n.lastHumanAt) : null,
      lastPostId: n.lastPostId,
    });
  }
  return out;
}

async function recentPostsForTarget(target: Target, limit = 12): Promise<RecentPost[]> {
  const col = target.kind === "t" ? sql`p.thread_id = ${target.id}` : sql`p.news_id = ${target.id}`;
  const list = await rows<RecentPost>(sql`
    SELECT p.id, u.handle, p.body,
           EXISTS (SELECT 1 FROM community_bot_personas bp WHERE bp.user_id = p.user_id) AS "isBot",
           (extract(epoch FROM p.created_at) * 1000)::float8 AS at
    FROM posts p JOIN users u ON u.id = p.user_id
    WHERE ${col} AND NOT p.hidden AND u.handle IS NOT NULL
    ORDER BY p.id DESC LIMIT ${limit}`);
  return list.reverse();
}

async function recentBotBodies(limit = 60): Promise<Set<string>> {
  const list = await rows<{ body: string }>(sql`
    SELECT p.body FROM posts p JOIN community_bot_personas bp ON bp.user_id = p.user_id
    WHERE NOT p.hidden ORDER BY p.id DESC LIMIT ${limit}`);
  return new Set(list.map((r) => normCmp(r.body)).filter(Boolean));
}

async function todayBotCounts(): Promise<{ messages: number; threads: number; lastThreadHoursAgo: number | null }> {
  const [r] = await rows<{ messages: number; threads: number; lastThreadAt: number | null }>(sql`
    SELECT
      (SELECT count(*)::int FROM posts p JOIN community_bot_personas bp ON bp.user_id = p.user_id
       WHERE (p.created_at AT TIME ZONE 'Europe/Istanbul')::date = (now() AT TIME ZONE 'Europe/Istanbul')::date) AS messages,
      (SELECT count(*)::int FROM threads t JOIN community_bot_personas bp ON bp.user_id = t.user_id
       WHERE (t.created_at AT TIME ZONE 'Europe/Istanbul')::date = (now() AT TIME ZONE 'Europe/Istanbul')::date) AS threads,
      (SELECT (extract(epoch FROM max(t.created_at)) * 1000)::float8 FROM threads t JOIN community_bot_personas bp ON bp.user_id = t.user_id) AS "lastThreadAt"`);
  return {
    messages: r?.messages ?? 0,
    threads: r?.threads ?? 0,
    lastThreadHoursAgo: r?.lastThreadAt ? (Date.now() - r.lastThreadAt) / 3_600_000 : null,
  };
}

/* ---------- Persona seçimi ---------- */

function pickSpeakers(accounts: BotAccount[], hour: number, roomKey: RoomKey | null, count: number, excludeHandles: string[] = []): BotAccount[] {
  const banned = new Set(excludeHandles);
  const avail = accounts.filter((a) => !banned.has(a.handle));
  const awake = avail.filter((a) => isPersonaActiveAt(a.persona, hour));
  const pool = awake.length >= count ? awake : avail;

  const weighted = pool.map((a) => {
    let w = 1;
    if (roomKey && a.persona.favoriteRooms.includes(roomKey)) w += 2.5;
    // Son 45 dk içinde konuşmuş olana biraz daha az ağırlık ver
    if (a.lastSpokeAt) {
      const mins = (Date.now() - Date.parse(a.lastSpokeAt)) / 60_000;
      if (mins < 45) w *= 0.35;
      else if (mins > 180) w *= 1.4;
    } else {
      w *= 1.5;
    }
    return { a, score: w * (0.4 + Math.random()) };
  });
  return weighted.sort((x, y) => y.score - x.score).slice(0, count).map((x) => x.a);
}

/* ---------- AI Destekli Üretim ---------- */

const COMMON_DISCORD_RULES = `
KRİTİK KURALLAR (asla bozma):
- Burası Türkiye'de manga/anime seven insanların takıldığı bir Discord sohbet kanalı gibi akmalı.
- Mesajlar GERÇEK Türk insanı gibi yazılmalı: kısa (çoğu 3-18 kelime), rahat, doğal.
- TEK MESAJA SIĞDIRMA ZORUNLULUĞU YOK: Gerçek insanlar sık sık iki düşüncesini 2 ayrı kısa mesaj halinde art arda atar! Örneğin bir karakter önce soruya cevap verip 4-12 saniye sonra AYNI handle ile ikinci bir kısa mesajda ek yorum yapabilir ya da soru sorabilir ("bez ciltli ve şömizli olduğu için öyle duruyo normaldir" -> 6 sn sonra aynı kişi: "okuyan var mı bunu sonu nasıl bitiyo?").
- YAZIM VE NOKTALAMA HERKESDE AYNI OLMASIN — her karakterin kendi profiline uy:
  * Kimi yazım kurallarına, büyük harfe, noktaya ve soru işaretine (?) düzgün dikkat eder.
  * Kimi yazım kurallarını hiç umursamaz, küçük harfle yazar, kısaltma kullanır ('slm', 'knk', 'bnc', 'tmm', 'eyw', 'vll', 'fln', 'ztn', 'nbr', 'aynn', 'nası', 'bisey', 'bi').
  * İngilizce klavye kullanan karakterler Türkçe harf (ç, ğ, ı, ö, ş, ü) kullanmaz ("bu sekilde yazabilecegine inaniyorum ben cogu kisinin", "baskisi nasil bunun?", "cok iyiymis").
  * Soru cümlelerinde karakterin stiline göre soru işareti ('?', '??', '?!') kullanmayı UNUTMA — bütün kullanıcılar soru işaretsiz yazmasın.
  * Profilinde gündelik argo olan karakterler, başka bir üyeye hakaret etmeden sadece duruma tepki olarak ara sıra doğal 'aq' veya 'amk' kullanabilir ("fiyatlar yine uçmuş aq", "kargo 3 gündür şubede yatıyo amk"); ama her mesajda değil, sadece doğal düştüğünde.
- ASLA yapay zekâ gibi konuşma! Yasaklı şeyler: "Harika bir soru", "Kesinlikle katılıyorum", "Elbette", "Siz ne düşünüyorsunuz?", "Keyifli okumalar", ansiklopedik özetler, madde işaretli listeler, aşırı ünlem/emoji yığını.
- Hikâye spoiler'ı vereceksen sadece ||gizli kısım|| biçiminde gizle.
- Korsan/izinsiz manga okuma sitesi adı veya kişilere yönelik ağır küfür/hakaret ASLA yazma.
- Sadece geçerli JSON döndür, başka açıklama ekleme.`;

type AiPlannedMessage = { handle: string; body: string; replyToPrev?: boolean; delaySec?: number };
type AiDialoguePlan = {
  messages: AiPlannedMessage[];
  reaction?: { handle: string; emoji: string } | null;
};

async function generateAiDialogue(opts: {
  space: ChatSpace;
  speakers: BotAccount[];
  history: RecentPost[];
  catalog: { series: CatalogSeries[]; deals: CatalogDeal[] };
  turnCount: number;
  replyingToHuman: boolean;
}): Promise<AiDialoguePlan | null> {
  const cfg = await getAiConfig();
  if (!cfg.configured) return null;

  const speakerDocs = opts.speakers
    .map((s) => `- ${s.handle}: ${s.persona.voicePrompt}`)
    .join("\n");
  const historyLines = opts.history.length
    ? opts.history.slice(-10).map((m) => `${m.handle}: ${m.body.slice(0, 180)}`).join("\n")
    : "(Bu sohbette henüz mesaj yok, ilk muhabbeti siz açıyorsunuz)";
  const seriesSample = shuffle(opts.catalog.series).slice(0, 8)
    .map((s) => `${s.title} (${s.publisher}, ${s.volumes} cilt)`)
    .join(", ");
  const dealsSample = opts.catalog.deals.slice(0, 5)
    .map((d) => `${d.seriesTitle} ${volumeShort(d.volumeNumber, d.volumeLabel)} — ${d.storeName} ${formatPrice(d.price)}`)
    .join(" | ");

  const maxMessages = Math.min(5, opts.turnCount + 2);
  const taskNote = opts.replyingToHuman
    ? `Son mesajı atan kişi (@${opts.history.at(-1)?.handle}) gerçek bir üye. Ona doğal, samimi ve kısa şekilde cevap verin (en fazla ${maxMessages} mesaj; bir karakter cevabını isterse 2 kısa mesaj halinde peş peşe bölebilir).`
    : opts.turnCount > 1
      ? `Seçili karakterler arasında toplam ${opts.turnCount}-${maxMessages} mesajlık kısa, doğal bir sohbet akışı yaz. Bir karakter söyleyeceğini tek mesaja sıkıştırmak yerine isterse AYNI handle ile peş peşe 2 kısa mesaj (4-12 sn arayla) atabilir. Herkesin kendi yazım tarzı (düzgün yazım, İngilizce klavye, kısaltma, soru işareti vb.) net belli olsun.`
      : `Seçili karakter (${opts.speakers[0].handle}) bu sohbete 1 veya art arda 2 kısa doğal mesaj bıraksın (iki mesaj atarsa aradaki delaySec 4-12 saniye olsun).`;

  const userPrompt = [
    `Sohbet alanı: "${opts.space.title}" (tür: ${opts.space.kind}${opts.space.roomKey ? `, oda: ${opts.space.roomKey}` : ""}${opts.space.seriesTitle ? `, seri: ${opts.space.seriesTitle}` : ""})`,
    `Konuşacak karakterler:\n${speakerDocs}`,
    seriesSample ? `Sitedeki gerçek serilerden örnekler: ${seriesSample}` : "",
    dealsSample && (opts.space.roomKey === "firsatlar" || opts.space.roomKey === "genel") ? `Güncel indirimlerden örnekler: ${dealsSample}` : "",
    `Son mesajlar:\n${historyLines}`,
    `Görev: ${taskNote}`,
    `JSON şeması: {"messages":[{"handle":"...","body":"...","replyToPrev":false,"delaySec":0}],"reaction":{"handle":"...","emoji":"🔥"} | null}`,
    `Not: İlk mesajın delaySec değeri 0 olsun. Aynı kişi peş peşe 2. mesajını atıyorsa delaySec 4-12 arası ve replyToPrev false olsun; farklı kişi cevap veriyorsa delaySec 35-165 arası olsun. "handle" mutlaka yukarıdaki karakterlerden biri olsun.`,
  ].filter(Boolean).join("\n\n");

  try {
    const res = await callAiModel(cfg, {
      systemPrompt: `Sen Mangastik Türkçe manga topluluğunun doğal sohbet akışını üreten motorsun.\n${COMMON_DISCORD_RULES}`,
      messages: [{ role: "user", content: userPrompt }],
      temperature: 0.92,
      maxTokens: 800,
      allowSearch: false,
      jsonMode: true,
    });
    const parsed = extractJsonObject(res.text);
    if (!parsed || !Array.isArray(parsed.messages)) return null;

    const validHandles = new Set(opts.speakers.map((s) => s.handle));
    const messages: AiPlannedMessage[] = [];
    for (const raw of parsed.messages.slice(0, maxMessages)) {
      if (!raw || typeof raw !== "object") continue;
      const item = raw as Record<string, unknown>;
      const handle = typeof item.handle === "string" && validHandles.has(item.handle) ? item.handle : opts.speakers[messages.length % opts.speakers.length].handle;
      const body = sanitizeBotText(item.body, 320);
      if (!body) continue;
      const sameAsPrev = messages.length > 0 && handle === messages[messages.length - 1].handle;
      messages.push({
        handle,
        body,
        replyToPrev: sameAsPrev ? false : Boolean(item.replyToPrev),
        delaySec:
          messages.length === 0
            ? 0
            : sameAsPrev
              ? Math.min(16, Math.max(4, Number(item.delaySec) || randInt(5, 11)))
              : Math.min(220, Math.max(30, Number(item.delaySec) || randInt(40, 140))),
      });
    }
    if (!messages.length) return null;

    let reaction: { handle: string; emoji: string } | null = null;
    if (parsed.reaction && typeof parsed.reaction === "object") {
      const rx = parsed.reaction as Record<string, unknown>;
      if (typeof rx.handle === "string" && validHandles.has(rx.handle) && isEmoji(rx.emoji)) {
        reaction = { handle: rx.handle, emoji: rx.emoji };
      }
    }
    return { messages, reaction };
  } catch {
    return null;
  }
}

type AiThreadPlan = {
  handle: string;
  title: string;
  body: string;
  seriesId: number | null;
  replies: { handle: string; body: string; delaySec: number }[];
};

async function generateAiNewThread(opts: {
  opener: BotAccount;
  repliers: BotAccount[];
  targetSeries: CatalogSeries | null;
  existingTitles: string[];
}): Promise<AiThreadPlan | null> {
  const cfg = await getAiConfig();
  if (!cfg.configured) return null;

  const people = [opts.opener, ...opts.repliers].map((s) => `- ${s.handle}: ${s.persona.voicePrompt}`).join("\n");
  const topicCtx = opts.targetSeries
    ? `Bağlı seri: ${opts.targetSeries.title} (${opts.targetSeries.publisher}, ${opts.targetSeries.volumes} cilt${opts.targetSeries.animeNote ? `, anime notu: ${opts.targetSeries.animeNote}` : ""})`
    : `Genel manga/anime/koleksiyon sohbet konusu (belirli tek seriye bağlı değil)`;

  const userPrompt = [
    topicCtx,
    `Konuyu açan: ${opts.opener.handle}`,
    `Sonradan cevap yazacaklar:\n${people}`,
    opts.existingTitles.length ? `Zaten açık olan son başlıklar (bunları tekrarlama): ${opts.existingTitles.slice(0, 10).join(" | ")}` : "",
    `Görev: ${opts.opener.handle} ağzından merak uyandıran, gerçek bir Türk manga okurunun açacağı doğal bir tartışma başlığı + 1-2 cümlelik kısa açılış mesajı yaz. Ardından diğer karakterlerden ${opts.repliers.length} kısa cevap üret.`,
    `JSON şeması: {"title":"...","body":"...","replies":[{"handle":"...","body":"...","delaySec":120}]}`,
  ].filter(Boolean).join("\n\n");

  try {
    const res = await callAiModel(cfg, {
      systemPrompt: `Sen Mangastik Türkçe manga topluluğunda doğal tartışma konusu açan motorsun.\n${COMMON_DISCORD_RULES}`,
      messages: [{ role: "user", content: userPrompt }],
      temperature: 0.92,
      maxTokens: 700,
      allowSearch: false,
      jsonMode: true,
    });
    const parsed = extractJsonObject(res.text);
    if (!parsed) return null;
    const title = sanitizeBotTitle(parsed.title);
    const body = sanitizeBotText(parsed.body, 360);
    if (!title || !body) return null;

    const validRepliers = new Set(opts.repliers.map((r) => r.handle));
    const replies: { handle: string; body: string; delaySec: number }[] = [];
    if (Array.isArray(parsed.replies)) {
      for (const raw of parsed.replies.slice(0, 2)) {
        if (!raw || typeof raw !== "object") continue;
        const r = raw as Record<string, unknown>;
        const handle = typeof r.handle === "string" && validRepliers.has(r.handle) ? r.handle : opts.repliers[replies.length % opts.repliers.length].handle;
        const rBody = sanitizeBotText(r.body, 280);
        if (!rBody) continue;
        replies.push({ handle, body: rBody, delaySec: Math.min(360, Math.max(70, Number(r.delaySec) || randInt(95, 240))) });
      }
    }
    return { handle: opts.opener.handle, title, body, seriesId: opts.targetSeries?.id ?? null, replies };
  } catch {
    return null;
  }
}

/* ---------- Yerleşik Katalog-Tabanlı Doğal Türkçe Motor (AI yoksa/hata verirse) ---------- */

function buildBuiltinDialogue(opts: {
  space: ChatSpace;
  speakers: BotAccount[];
  history: RecentPost[];
  catalog: { series: CatalogSeries[]; deals: CatalogDeal[] };
  usedBodies: Set<string>;
  turnCount: number;
  replyingToHuman: boolean;
}): AiDialoguePlan | null {
  const s1 = opts.catalog.series.length ? pick(opts.catalog.series) : { id: 0, slug: "berserk", title: "Berserk", publisher: "Athica", genres: ["Seinen"], volumes: 8, cover: null, animeNote: null };
  const s2 = opts.catalog.series.length > 1 ? pick(opts.catalog.series.filter((x) => x.id !== s1.id)) : s1;
  const deal = opts.catalog.deals.length ? pick(opts.catalog.deals) : null;
  const targetTitle = opts.space.seriesTitle || s1.title;

  const [a, b, c] = opts.speakers;

  // Gerçek bir kullanıcının mesajına doğal, konuya uygun karşılık
  if (opts.replyingToHuman && opts.history.length) {
    const last = opts.history[opts.history.length - 1];
    const q = last.body.toLocaleLowerCase("tr");
    let pool: [string, string?][];
    if (q.includes("?") || /öneri|tavsiye|hangisi|başla|basla|devam/.test(q)) {
      pool = [
        [`@${last.handle} bence ${s1.title} ile başla ya, ilk ciltleri bile baya sarıyor`, "aynen ben de onu diyecektim, akıp gidiyo"],
        [`@${last.handle} ${s1.title} güzel gider hocam, ${s1.publisher} baskısı da fena değil`, `bi de ${s2.title} bakabilirsin aklında olsun`],
        [`@${last.handle} biraz zevkine bağlı ama ${s1.title} üzmüyor genelde`, "katılıyorum, tek oturuşta 2 cilt bitirmiştik"],
        [`@${last.handle} ben olsam ${s2.title} seçerdim, tempo hiç düşmüyo`],
      ];
    } else if (/fiyat|indirim|pahalı|pahali|kargo|tl|lira|stok/.test(q)) {
      pool = [
        [`@${last.handle} valla fiyatlar uçtu ya, kampanya beklemeden almak zor artık`, "aynen sepete atıp bekliyorum ben de"],
        [`@${last.handle} geçen baktım kargo eşiği de yükselmiş, tek cilt alınca mantıksız oluyo`, "iki üç cilt biriktirip almak en temizi"],
        deal
          ? [`@${last.handle} bu arada ${deal.seriesTitle} ${volumeShort(deal.volumeNumber, deal.volumeLabel)} ${deal.storeName}'da ${formatPrice(deal.price)} olmuş gözüne çarptıysa`]
          : [`@${last.handle} bazen gece yarısı bi anda düşüyo fiyatlar, alarm kurmak işe yarıyo`],
      ];
    } else if (/baskı|baski|çeviri|ceviri|kağıt|kagit|kapak|cilt/.test(q)) {
      pool = [
        [`@${last.handle} son baskılarda kâğıt bi tık incelmiş gibi geldi bana da ama okunuyo yine`, "çeviri iyiyse ben çok takılmıyorum ya"],
        [`@${last.handle} kapağı canlı görünce çok daha iyi duruyo rafta`, "sırt hizası tutsun yeter valla 😅"],
      ];
    } else {
      pool = [
        [`@${last.handle} harbi öyle ya ben de geçen aynı şeyi düşündüm`, "aynen katılıyorum"],
        [`@${last.handle} cidden mi, ben de haftasonu bakayım ona o zaman`],
        [`@${last.handle} valla doğru diyosun, bi ara bende de aynısı olmuştu`, "herkes aynı dertten muzdarip 😂"],
      ];
    }
    for (const pair of shuffle(pool)) {
      const m1 = sanitizeBotText(pair[0]);
      if (!m1 || opts.usedBodies.has(normCmp(m1))) continue;
      const messages: AiPlannedMessage[] = [{ handle: a.handle, body: m1, replyToPrev: true, delaySec: 0 }];
      if (pair[1] && b && opts.turnCount >= 2) {
        const m2 = sanitizeBotText(pair[1]);
        if (m2 && !opts.usedBodies.has(normCmp(m2))) {
          messages.push({ handle: b.handle, body: m2, replyToPrev: false, delaySec: randInt(40, 110) });
        }
      }
      return { messages, reaction: b ? { handle: b.handle, emoji: pick(b.persona.favReactions) } : null };
    }
  }

  // Oda ve hedef türüne göre zengin çoklu/tekli doğal sohbet havuzu (string = tek mesaj, [s1, s2] = aynı kişiden art arda 2 kısa mesaj)
  type TurnText = string | readonly string[];
  let scripts: TurnText[][] = [];
  const aSlang = Boolean(a?.persona.casualSlang);

  if (opts.space.kind === "news") {
    scripts = [
      [[`bu haberi yeni gördüm ya`, `türkçe baskıya yansıması kaç ay sürer acaba?`], `en az bi 6 ayı var gibi geliyo bana`, `bekleriz ya yeter ki düzgün çevirsinler`],
      [`sonunda güzel haber geldi, bayağıdır sessizdi ortalık`, `aynn takip ediyodum ben de sevindim`],
      [aSlang ? `bunu görünce yine sepet dolmaya başladı aq 😅` : `bunu görünce yine sepet dolmaya başladı şimdiden 😅`, `cüzdan zaten ay ortasını görmeden bitiyo`],
      [`haberdeki detay hoşuma gitti, umarım ertelenmez`, `genelde 1-2 ay kayıyo ama bakalım`],
      [[`baya heyecanlandım ya`, `bakalım beklentiyi karşılayacak mı?`]],
    ];
  } else if (opts.space.kind === "release") {
    scripts = [
      [[`eline ulaşan var mı bu cilt?`, `baskı kalitesi nasıl bilen var mı`], `dün geldi bana, kâğıt fena değil ama şömiz hafif ince gibi`, `çeviride bi gariplik yoksa alınır o zaman`],
      [`sonunda çıktı ya kaç haftadır bekliyodum`, [`ben de sepete attım`, `kargo eşiği tamamlanınca vericem siparişi`]],
      [`mağazada gözüme çarptı kapağı baya iyi duruyo canlıda`, `akşam alırım muhtemelen dayanamadım`],
      [`çeviri önceki ciltle tutarlı mı, çevirmen değişmemişti dimi?`, `aynı kişi çevirmiş diye gördüm künyede, gayet akıcıydı`],
    ];
  } else if (opts.space.kind === "discussion" || opts.space.kind === "club" || opts.space.kind === "question") {
    scripts = [
      [[`${targetTitle} tarafında ben 2. ciltten sonra iyice bağlandım ya`, `başı biraz yavaş ama sonra fena açılıyo`], `aynen sabreden kazanıyo bu seride`, `ben ilk ciltte bile baya sevmiştim şahsen`],
      [`bunun türkçe çevirisini beğenen tek ben miyim yoksa genel memnun mu?`, `ilk baskıda bi iki yazım hatası vardı ama sonra toparladılar`, `okurken hiç gözüme batmadı valla gayet akıcı`],
      [[`${targetTitle} okumaya yeni başladım`, `diğer ciltlerin stoğu kolay bulunuyo mu?`], `ara ciltlerden biri bazen tükeniyo ama tekrar basıyolar genelde`, `evet denk geldikçe toplamak en iyisi`],
      [`rafta yan yana dizince ${targetTitle} sırtları aşırı iyi duruyo ya`, `sırf o görüntü için seti tamamlamaya çalışıyorum`],
      [`bu konuyu ben de merak ediyodum iyi ki açılmış, takipteyim`],
    ];
  } else if (opts.space.roomKey === "firsatlar") {
    scripts = [
      ...(deal
        ? [
            [[`${deal.seriesTitle} ${volumeShort(deal.volumeNumber, deal.volumeLabel)} ${deal.storeName}'da ${formatPrice(deal.price)} olmuş`, `eksik olan varsa kaçırmasın bnc`], `oo iyi düşmüş harbi, sepete attım bile`, `kargoyu kurtarmak için yanına bi cilt daha bakıyorum şu an`],
            [`${deal.storeName} tarafında ${deal.seriesTitle} baya inmiş (${formatPrice(deal.price)}), geçen hafta daha pahalıydı`, `eyw gördüğüm iyi oldu ya`, `etiket fiyatından almak artık hayal oldu ztn`],
          ]
        : []),
      [`hafta sonu kampanyası olur mu sizce yoksa şimdiden mi alsam?`, `ayın son haftası genelde ekstra indirim kodu çıkıyo, acelen yoksa 2-3 gün bekle`, `mantıklı o zaman alarm kurup bekleyeyim`],
      [aSlang ? `kargo bedava sınırını geçmek için 1 manga alacakken 4 manga aldım yine aq` : `kargo bedava sınırını geçmek için 1 manga alacakken 4 manga aldım yine`, [`klasik ya herkesin başına geliyo o 😂`, `en azından kargo parası vermedik diye kendimizi kandırıyoruz`]],
      [`${s1.title} set olarak mı daha uyguna geliyo tek tek indirim kovalayınca mı?`, `indirim yakalarsan tek tek daha ucuza geliyo ama stok bitme riski var`],
      [`şu an ${s2.publisher} baskılarında en mantıklı fiyat hangi sitede denk geldi size?`, `ben genelde burdan karşılaştırıp en ucuz hangisiyse ordan geçiyorum`],
    ];
  } else if (opts.space.roomKey === "ne-okusam") {
    scripts = [
      [[`${s1.title} bitirdim boşluğa düştüm`, `buna benzer ne önerirsiniz?`], `${s2.title} okumadıysan direkt ona gir bence`, `aynn ${s2.title} temposu çok iyi, hiç sıkmıyo`],
      [`akşamları yatmadan 1 cilt okuyabileceğim kafa yormayan bi seri arıyorum`, `kısa bitmiş bi şey istiyosan 3-5 ciltlik seriler çok rahat oluyo`, `evet 40 ciltlik seriye başlayınca gözüm korkuyo benim de`],
      [`${s1.title} için çok övüyolar ama gerçekten abartıldığı kadar var mı?`, `ilk cilt biraz ısınma turu gibi ama 2-3'te fena açılıyo`, `tmm ya 1. cildi alıp bi şans vereyim o zaman`],
      [`uzun soluklu değil de maksimum 10-15 ciltte biten sağlam bi seri önerecek var mı?`, `${s2.title} tam o kafada aslında, hem toplaması da kolay`],
      [[`bugün neye başlasam diye 20 dakikadır rafa bakıyorum 😅`, `karar veremedim bi türlü`], `gözüne ilk çarpanı çek oku ya düşünürsen hiç başlayamıyosun`],
    ];
  } else if (opts.space.roomKey === "raflar") {
    scripts = [
      [[`rafı yeniden dizdim sonunda`, `yayınevine göre mi türe göre mi diziyosunuz siz?`], `ben yayınevine göre diziyorum boyutlar eşit duruyo öbür türlü gözüm takılıyo`, `renk sırasına dizenleri görüyorum çok hoş ama aradığımı bulamam ben`],
      [aSlang ? `yeni gelen kargoları yerleştirecek yer kalmadı aq, çift sıra dizmeye başladım artık` : `yeni gelen kargoları yerleştirecek yer kalmadı, çift sıra dizmeye başladım artık`, `çift sıra başlayınca ikinci kitaplık alma vakti gelmiş demektir 😂`, `valla odada duvar kalmadı ki`],
      [`şeffaf manga poşeti kullanan var mı, gerçekten sararmayı geciktiriyo mu?`, `toz ve köşe aşınması için baya işe yarıyo, güneş görmezse sararma da çok az oluyo`, `iyi o zaman sevdiğim serilere geçireyim ben de`],
      [`${s1.title} ciltlerinin sırt tasarımı yan yana gelince çok iyi duruyo ya`, `evet özellikle ${s1.publisher} son serilerde baya özeniyo sırtlara`],
      [`bugün rafın tozunu aldım diye 2 saat gitti ama tertemiz oldu içim açıldı`],
    ];
  } else if (opts.space.roomKey === "anime") {
    scripts = [
      [[`bu sezon takip ettiğiniz anime var mı?`, `ben iki tanesine başladım baya sardı`], `ben haftalık bekleyemiyorum ya sezon bitince toplu izliyorum`, `haftalık bekleyince mangasına kayıyorum direkt 😂`],
      [`${s1.title} animesinden sonra mangaya geçen var mı, aradaki fark çok mu?`, `manga çizimleri baya daha detaylı, bazı sahneleri animede kesmişler`, `bi de okuma hızın kendine göre oluyo mangada daha keyifli`],
      [`açılış şarkısı o kadar iyi ki her bölüm geçmeden izlediğim nadir animelerden`, `bazen sırf ost yüzünden eski bölümleri açıp bakıyorum ben de`],
      [`uyarlamalarda mangadaki o karanlık atmosferi bazen yakalayamıyolar ya`, `aynen siyah beyaz mürekkep havası başka oluyo`, `yine de iyi stüdyoya denk gelince fena çıkıyo`],
      [`bu akşam yeni bölüm düşüyodu dimi? spoiler yemeden izleyeyim hemen`],
    ];
  } else {
    // genel sohbet
    scripts = [
      [`slm millet bugün ne okuyosunuz?`, [`ben ${s1.title} devam ediyorum kahvemi aldım geçtim`, `baya akıyo valla`], `afiyet olsun, kaçıncı cilttesin?`],
      [aSlang ? `kargo şubede dağıtımda yazıyo sabahtan beri amk, kapıyı dinliyorum resmen` : `kargo şubede dağıtımda yazıyo sabahtan beri, kapıyı dinliyorum resmen`, `kesin evden çıktığın 5 dakikada gelip "bulamadık" yazıcaklar 😂`, `ağzını hayra aç ya 3 cilt var içinde`],
      [aSlang ? `ya fiyatlar uçmuş aq her cilt alırken 3 kere düşünüyorum artık` : `ya bu aralar manga fiyatları yüzünden her cilt alırken 3 kere düşünüyorum`, `aynen artık sırf gerçekten sevdiğim serileri fiziksel topluyorum`, `en mantıklısı o valla yoksa yetişilmiyo`],
      [[`${s1.title} ile ${s2.title} arasında kaldım`, `bu ay hangisinin devam ciltlerini alsam sizce?`], `stokta azalan hangisiyse önce onu kapat bence`, `harbi mantıklı, sonra 4. cilt karaborsa oluyo`],
      [`akşam iş/okul sonrası tek kafa dağıtan şey açıp bi cilt okumak ya`, `valla telefona bakmaktan çok daha iyi geliyo`, `bi de yanında çay olunca tadından yenmiyo`],
      [`hafta sonu kitapçıya uğrayıp sırf kapaklara bakıp çıkıcam diyorum hiç boş çıkamıyorum`, `kimse boş çıkamıyo ki ordan 😅`],
      [`sizce bi seriyi toplarken bütün ciltleri çıkana kadar beklemek mi yoksa çıktıkça almak mı?`, `çıktıkça almak daha iyi ya, eski baskıları sonra bulmak ölüm`],
      [`günaydın / iyi akşamlar derken yine saat olmuş kaç, son 1 bölüm diyip yatıyorum`, `o son 1 bölüm hiç 1 bölüm olmuyo ama`],
    ];
  }

  for (const sc of shuffle(scripts)) {
    const slice = sc.slice(0, Math.max(1, Math.min(opts.turnCount, opts.speakers.length)));
    const flatLines = slice.flatMap((t) => (typeof t === "string" ? [t] : [...t]));
    if (flatLines.some((line) => opts.usedBodies.has(normCmp(line)))) continue;
    const messages: AiPlannedMessage[] = [];
    for (let i = 0; i < slice.length; i++) {
      const turn = slice[i];
      const speaker = opts.speakers[i % opts.speakers.length];
      const parts = typeof turn === "string" ? [turn] : [...turn];
      for (let pi = 0; pi < parts.length; pi++) {
        const isFirst = messages.length === 0;
        const sameAsPrev = pi > 0;
        messages.push({
          handle: speaker.handle,
          body: parts[pi],
          replyToPrev: !sameAsPrev && i === 1 && Math.random() < 0.5,
          delaySec: isFirst ? 0 : sameAsPrev ? randInt(5, 11) : randInt(35, 125),
        });
      }
    }
    const reactor = c ?? b;
    const reaction = reactor && Math.random() < 0.55
      ? { handle: reactor.handle, emoji: pick(reactor.persona.favReactions) }
      : null;
    return { messages, reaction };
  }
  return null;
}

function buildBuiltinNewThread(opts: {
  opener: BotAccount;
  repliers: BotAccount[];
  targetSeries: CatalogSeries | null;
  existingTitles: string[];
}): AiThreadPlan | null {
  const existing = new Set(opts.existingTitles.map(normCmp));
  const s = opts.targetSeries;
  const candidates: { title: string; body: string; seriesId: number | null; replies: string[] }[] = s
    ? [
        {
          title: `${s.title} çeviri ve baskı kalitesi hakkında ne düşünüyosunuz?`,
          body: `${s.publisher} baskısından toplamaya başlamayı düşünüyorum da son ciltlerde kâğıt ve çeviri nasıl gidiyo, memnun musunuz?`,
          seriesId: s.id,
          replies: [
            `bende ilk ciltler var gayet akıcıydı, çeviride gözüme batan bi şey olmadı`,
            `kâğıt kalitesi ortalama üstü bence, indirimde yakalarsan düşünmeden al`,
          ],
        },
        {
          title: `${s.title} en sevdiğiniz ark ya da cilt hangisi oldu?`,
          body: `spoiler vermeden (ya da ||gizleyerek||) yazalım, sizce serinin zirve yaptığı kısım neresiydi?`,
          seriesId: s.id,
          replies: [
            `benim için 3. ciltten sonrası bambaşka bi seviyeye çıkıyo ya, tempo hiç düşmüyo`,
            `ilk cildin havası bile ayrı güzeldi bence, tekrar okuyasım geldi şimdi`,
          ],
        },
        {
          title: `${s.title} animesinden sonra mangaya geçmeye değer mi?`,
          body: `animesini bitirdim ama mangadaki çizim tarzı ve detaylar için baştan mı alsam yoksa kaldığı yerden mi devam etsem kararsızım.`,
          seriesId: s.id,
          replies: [
            `valla bütçen el veriyosa baştan al, mangadaki panellerin tadı başka`,
            `ben kaldığı yerden devam etmiştim hiç kopukluk yaşamadım, ikisi de olur`,
          ],
        },
      ]
    : [
        {
          title: `Manga raflarınızı neye göre diziyorsunuz?`,
          body: `Yayınevine göre dizince boylar tutuyo ama türler karışıyor, sizde nasıl bi düzen var merak ettim.`,
          seriesId: null,
          replies: [
            `ben yayınevi + boy sırasına göre diziyorum, biri uzun biri kısa durunca gözüm takılıyo`,
            `okuduklarım üst rafta, sırada bekleyenler alt rafta duruyo bende`,
          ],
        },
        {
          title: `Tek oturuşta bitirdiğiniz en akıcı kısa manga serisi hangisi?`,
          body: `Uzun 30-40 ciltlik serilere ara verip 3-6 ciltlik sağlam bi şey okumak istiyorum, aklınıza ilk ne geliyo?`,
          seriesId: null,
          replies: [
            `kısa korku/gerilim seviyosan Junji Ito ciltleri tek akşamda bitiyo fena sarıyor`,
            `ben de son zamanlarda kısa bitmiş serilere döndüm, hem rafı doldurmuyo hem yarım kalma derdi yok`,
          ],
        },
        {
          title: `Aylık manga bütçenizi nasıl ayarlıyorsunuz?`,
          body: `Fiyatlar malum, her ay kaç cilt alıyosunuz ya da sadece büyük indirim dönemlerini mi bekliyorsunuz?`,
          seriesId: null,
          replies: [
            `ayda 3-4 cilt sınırı koydum kendime ama güzel indirim görünce bozuluyo genelde 😅`,
            `sepeti hazırlayıp fiyat alarmı kuruyorum, düşenleri toplu alınca kargo da bedava geliyo`,
          ],
        },
        {
          title: `Türkçe baskısını en çok beklediğiniz ama hâlâ gelmeyen seri hangisi?`,
          body: `Yayınevleri son dönemde baya yeni lisans duyurdu ama hâlâ "şunu biri bassa keşke" dediğiniz seriler vardır kesin.`,
          seriesId: null,
          replies: [
            `eski klasik seinenlerden bi kaç tane daha gelse tadından yenmez valla`,
            `bazı popüler serilerin yeni cilt araları biraz kısalssa bana yeter şimdilik 😂`,
          ],
        },
      ];

  for (const c of shuffle(candidates)) {
    if (existing.has(normCmp(c.title))) continue;
    return {
      handle: opts.opener.handle,
      title: c.title,
      body: c.body,
      seriesId: c.seriesId,
      replies: c.replies.slice(0, opts.repliers.length).map((r, i) => ({
        handle: opts.repliers[i].handle,
        body: r,
        delaySec: randInt(95, 230) * (i + 1),
      })),
    };
  }
  return null;
}

/* ---------- İlk Kurulum Başlangıç Sohbeti (Tek Seferlik, Geçmişe Yayılı) ---------- */

export async function bootstrapInitialChat(accounts: BotAccount[]): Promise<number> {
  const settings = await getBotSettings();
  if (settings.bootstrappedAt) return 0;

  // Botlar zaten yazmışsa bootstrap'i atla ama işaretle.
  const [cnt] = await rows<{ n: number }>(sql`
    SELECT count(*)::int AS n FROM posts p JOIN community_bot_personas bp ON bp.user_id = p.user_id`);
  if ((cnt?.n ?? 0) > 0) {
    await rows(sql`UPDATE community_bot_settings SET bootstrapped_at = now() WHERE id = 1 RETURNING id`);
    return 0;
  }

  const catalog = await loadCatalog();
  const spaces = await loadChatSpaces();
  const byRoom = new Map<RoomKey, ChatSpace>();
  for (const sp of spaces) if (sp.kind === "room" && sp.roomKey) byRoom.set(sp.roomKey, sp);

  const byKey = new Map(accounts.map((a) => [a.key, a]));
  const pickAcc = (k: string) => byKey.get(k) ?? accounts[0];
  const s1 = catalog.series[0]?.title ?? "Berserk";
  const s2 = catalog.series[1]?.title ?? "One Piece";
  const s3 = catalog.series[2]?.title ?? "Chainsaw Man";
  const deal = catalog.deals[0];

  const now = Date.now();
  const MIN = 60_000;
  let totalPosted = 0;

  // 5 genel odada doğal, geçmişe (1–13 saat önceye) yayılmış başlangıç muhabbetleri
  const roomSeeds: { room: RoomKey; hoursAgo: number; lines: { handle: string; body: string; gapMin: number; reply?: boolean; react?: { handle: string; emoji: string } }[] }[] = [
    {
      room: "genel",
      hoursAgo: 3.2,
      lines: [
        { handle: "kerem_34", body: `selam millet bugün ne okuyosunuz, ben ${s1} 2. cilde geçtim sonunda`, gapMin: 0 },
        { handle: "eylul_okur", body: `Selam! Ben de akşam kahvesiyle ${s2} devam etmeyi planlıyorum, kargom yeni geldi`, gapMin: 4, reply: true, react: { handle: "defne_k", emoji: "❤️" } },
        { handle: "batu_x", body: `benim kargo 2 gündür şubede yatıyo, gidip kendim alıcam en sonunda 😂`, gapMin: 7 },
        { handle: "mertcan", body: `${s1} ilerledikce cok daha iyi oluyo birakma`, gapMin: 11, reply: true, react: { handle: "kerem_34", emoji: "🔥" } },
      ],
    },
    {
      room: "ne-okusam",
      hoursAgo: 6.5,
      lines: [
        { handle: "umut_sn", body: `ya ben yeni yeni fiziksel toplamaya başladım da ${s3} ile ${s1} arasında kaldım, ilk hangisinden başlasam`, gapMin: 0 },
        { handle: "selin_b", body: `İkisi baya farklı kafalar aslında, daha hızlı tempolu bi şey istiyosan ${s3} çok akıcı gider`, gapMin: 5, reply: true },
        { handle: "alper_tr", body: `${s3} cilt sayısı olarak da başlangıç için daha rahat toplanır, indirimlerde setini de yakalarsın`, gapMin: 9, react: { handle: "umut_sn", emoji: "👍" } },
        { handle: "umut_sn", body: `eyvallah o zaman ilk 2 cildiyle bi başlayayım bakayım`, gapMin: 13 },
      ],
    },
    {
      room: "firsatlar",
      hoursAgo: 4.8,
      lines: [
        {
          handle: "kaan_99",
          body: deal
            ? `${deal.seriesTitle} ${volumeShort(deal.volumeNumber, deal.volumeLabel)} ${deal.storeName}'da ${formatPrice(deal.price)} olmuş, eksik olan varsa baksın bence`
            : `${s2} tarafında bazı ciltler baya düşmüş bugün, eksik ciltleri tamamlamak için iyi zaman`,
          gapMin: 0,
          react: { handle: "kerem_34", emoji: "🔥" },
        },
        { handle: "alper_tr", body: `kargo eşiğine dikkat edin, tek cilt alınca farkı kargoya gidiyo bazen`, gapMin: 6 },
        { handle: "batu_x", body: `kargo bedava olsun diye sepete 2 cilt daha attım yine, ay sonu yandık 😅`, gapMin: 10, react: { handle: "kaan_99", emoji: "😂" } },
      ],
    },
    {
      room: "raflar",
      hoursAgo: 9.4,
      lines: [
        { handle: "defne_k", body: `bugün rafı baştan dizdim ya, yayınevine göre ayırınca sırtlar aşırı düzenli duruyo`, gapMin: 0, react: { handle: "eylul_okur", emoji: "❤️" } },
        { handle: "eylul_okur", body: `Aynen, farklı boy ciltler yan yana gelince benim de gözüm takılıyo. Şeffaf poşet geçiriyo musun?`, gapMin: 8, reply: true },
        { handle: "defne_k", body: `sevdiğim serilere geçiriyorum tozlanmasın diye, baya iyi koruyo`, gapMin: 12 },
      ],
    },
    {
      room: "anime",
      hoursAgo: 5.5,
      lines: [
        { handle: "zeyno_m", body: `bu sezon takip ettiğiniz anime var mı, haftalık beklemek çok zor ya direkt mangaya kayıyorum`, gapMin: 0 },
        { handle: "mertcan", body: `sezon bitmeden izlemiyorum artik yarida kalinca sinir bozuyo`, gapMin: 6, reply: true },
        { handle: "zeyno_m", body: `hahaha haklısın aslında ama spoiler yememek için dayanamıyorum`, gapMin: 9, react: { handle: "batu_x", emoji: "😂" } },
      ],
    },
  ];

  for (const seed of roomSeeds) {
    const sp = byRoom.get(seed.room);
    if (!sp || sp.postCount > 0) continue;
    let prevId: number | null = null;
    for (const line of seed.lines) {
      const at = new Date(now - seed.hoursAgo * 3_600_000 + line.gapMin * MIN);
      const id = await postAsBot({
        account: pickAcc(line.handle),
        target: sp.target,
        body: line.body,
        replyTo: line.reply ? prevId : null,
        createdAt: at,
        emitLive: false,
      });
      if (id) {
        totalPosted++;
        if (line.react) {
          await reactAsBot({ userId: pickAcc(line.react.handle).userId, postId: id, emoji: line.react.emoji, targetKey: sp.target.key, emitLive: false });
        }
        prevId = id;
      }
    }
  }

  // 1-2 doğal başlangıç tartışma konusu (katalogdaki gerçek seri + genel konu)
  const firstSeries = catalog.series[0] ?? null;
  const starterThreads: {
    opener: string;
    seriesId: number | null;
    title: string;
    body: string;
    hoursAgo: number;
    replies: { handle: string; body: string; gapMin: number }[];
  }[] = [
    {
      opener: "alper_tr",
      seriesId: firstSeries?.id ?? null,
      title: firstSeries ? `${firstSeries.title} baskı ve çeviri kalitesi nasıl sizce?` : "Son zamanlarda en beğendiğiniz Türkçe manga baskısı hangisi?",
      body: firstSeries
        ? `${firstSeries.publisher} baskısından toplamaya devam ediyorum. İlk ciltlerle son çıkan ciltler arasında kâğıt ya da çeviri farkı hisseden var mı?`
        : `Bazı yayınevlerinin yeni baskılarında kâğıt ve kapak kalitesi baya toparladı gibi. Sizin elinize geçen en iyi baskı hangisiydi?`,
      hoursAgo: 11.2,
      replies: [
        { handle: "eylul_okur", body: `Çeviri bence gayet akıcı gidiyo, sadece son ciltte şömiz biraz ince geldi bana ama rafta güzel duruyo`, gapMin: 18 },
        { handle: "kerem_34", body: `ben de memnunum ya okurken hiç sırıtan bi yer olmadı, indirim yakaladıkça topluyorum`, gapMin: 35 },
      ],
    },
    {
      opener: "selin_b",
      seriesId: null,
      title: "Tek oturuşta biten kısa seri önerileri (en fazla 5-6 cilt)",
      body: `Uzun serilerin arasında nefes almak için kısa, bitmiş ve rafı çok doldurmayan seriler arıyorum. Sizde favori olanlar hangileri?`,
      hoursAgo: 7.8,
      replies: [
        { handle: "mertcan", body: `korku seviyosan uzumaki direkt 3 ciltte bitiyo, baskisi da guzel`, gapMin: 22 },
        { handle: "defne_k", body: `kısa serilerin en güzel yanı yarım kalma derdi olmaması ya, listeme not alıyorum burayı`, gapMin: 41 },
      ],
    },
  ];

  for (const st of starterThreads) {
    const opener = pickAcc(st.opener);
    const openAt = new Date(now - st.hoursAgo * 3_600_000);
    const tid = await createThread({
      userId: opener.userId,
      seriesId: st.seriesId,
      kind: "discussion",
      title: st.title,
      body: st.body,
      spoilerUpTo: null,
    });
    const openAtSql = pgTs(openAt);
    await rows(sql`UPDATE threads SET created_at = ${openAtSql}, last_post_at = ${openAtSql} WHERE id = ${tid} RETURNING id`);
    for (const rep of st.replies) {
      const id = await postAsBot({
        account: pickAcc(rep.handle),
        target: { key: `t${tid}`, kind: "t", id: tid },
        body: rep.body,
        createdAt: new Date(openAt.getTime() + rep.gapMin * MIN),
        emitLive: false,
      });
      if (id) totalPosted++;
    }
  }

  // En güncel habere (varsa) 1-2 kısa yorum
  if (catalog.recentNews.length > 0) {
    const news = catalog.recentNews[0];
    const target: Target = { key: `n${news.id}`, kind: "n", id: news.id };
    const existingNewsPosts = await recentPostsForTarget(target, 3);
    if (!existingNewsPosts.length) {
      const nAt = new Date(now - 2.4 * 3_600_000);
      const p1 = await postAsBot({
        account: pickAcc("zeyno_m"),
        target,
        body: `haberi görünce baya sevindim, umarım türkçe tarafa da gecikmeden gelir`,
        createdAt: nAt,
        emitLive: false,
      });
      if (p1) {
        totalPosted++;
        const p2 = await postAsBot({
          account: pickAcc("alper_tr"),
          target,
          body: `takipteyiz bakalım, detaylar netleşince daha çok belli olur`,
          replyTo: p1,
          createdAt: new Date(nAt.getTime() + 9 * MIN),
          emitLive: false,
        });
        if (p2) totalPosted++;
      }
    }
  }

  await rows(sql`
    UPDATE community_bot_settings
    SET bootstrapped_at = now(), last_run_at = now(), last_summary = ${`Başlangıç aktifliği kuruldu (${totalPosted} mesaj)`}, updated_at = now()
    WHERE id = 1 RETURNING id`);
  return totalPosted;
}

/* ---------- Ana Otonom Tur ---------- */

export async function runCommunityBotCycle(opts: { force?: boolean; now?: Date } = {}): Promise<BotCycleResult> {
  const now = opts.now ?? new Date();
  const force = Boolean(opts.force);
  const settings = await getBotSettings();

  if (!force && !settings.enabled) {
    return { ok: true, skipped: "disabled", posted: 0, queued: 0, summary: "Topluluk aktifliği kapalı." };
  }

  const accounts = await ensureBotPersonas();
  const bootstrapped = await bootstrapInitialChat(accounts);
  if (bootstrapped > 0 && !force) {
    return {
      ok: true,
      action: "bootstrap",
      engine: "builtin",
      posted: bootstrapped,
      queued: 0,
      summary: `İlk kurulum tamamlandı: ${accounts.length} üye ve ${bootstrapped} başlangıç mesajı eklendi.`,
    };
  }

  // Kuyrukta vakti gelen varsa önce onları temizle.
  await drainBotQueue({ now });

  const hour = istanbulHour(now);
  const counts = await todayBotCounts();

  // Günlük mesaj sınırı dolduysa sessiz kal.
  if (!force && counts.messages >= settings.dailyMessageCap) {
    return { ok: true, skipped: "daily_cap", posted: 0, queued: 0, summary: `Günlük sınır dolu (${counts.messages}/${settings.dailyMessageCap}).` };
  }

  // Gece geç saatlerde (03:00–07:59) çoğu turu doğal olarak pas geç (%85 uyku).
  if (!force && hour >= 3 && hour < 8 && Math.random() < 0.85) {
    return { ok: true, skipped: "night_quiet", posted: 0, queued: 0, summary: "Gece sessizliği." };
  }

  const [catalog, spaces, usedBodies] = await Promise.all([loadCatalog(), loadChatSpaces(), recentBotBodies(70)]);
  if (!spaces.length) {
    return { ok: true, skipped: "no_spaces", posted: 0, queued: 0, summary: "Aktif sohbet alanı bulunamadı." };
  }

  // 1) Öncelik: Son 3 saatte gerçek bir kullanıcının yazıp cevapsız kalmış mesajı var mı?
  const unansweredHuman = spaces.find(
    (sp) => !sp.lastByBot && sp.lastHumanAt !== null && now.getTime() - sp.lastHumanAt < 3 * 3_600_000,
  );

  // Eylem türünü seç
  type ActionKind = "reply_human" | "dialogue" | "single" | "new_thread" | "reaction" | "profile";
  let action: ActionKind;
  if (unansweredHuman && (force || Math.random() < 0.7)) {
    action = "reply_human";
  } else {
    const canNewThread =
      counts.threads < settings.dailyThreadCap &&
      (force || counts.lastThreadHoursAgo === null || counts.lastThreadHoursAgo >= 4.5);
    const r = Math.random();
    if (canNewThread && r < 0.14) action = "new_thread";
    else if (r < 0.54) action = "dialogue";
    else if (r < 0.78) action = "single";
    else if (r < 0.89) action = "reaction";
    else action = "profile";
  }

  // --- Eylem: Botlar arası profil etkileşimi (beğeni, takip, ziyaret, raf güncellemesi) ---
  if (action === "profile") {
    const prof = await runBotProfileInteraction(accounts, { now, hour, force });
    await recordRun(prof.summary);
    return { ok: true, action: "profile", engine: "builtin", posted: 0, queued: 0, summary: prof.summary };
  }

  // Sohbet turlarının yanında da organik olarak sessiz profil etkileşimi yürüsün.
  if (!force && Math.random() < 0.45) {
    await runBotProfileInteraction(accounts, { now, hour });
  }

  const byHandle = new Map(accounts.map((a) => [a.handle, a]));

  // --- Eylem: Yeni konu açma ---
  if (action === "new_thread") {
    const openerPool = accounts
      .filter((a) => isPersonaActiveAt(a.persona, hour) || force)
      .sort((x, y) => y.persona.threadAffinity * Math.random() - x.persona.threadAffinity * Math.random());
    const opener = openerPool[0] ?? pick(accounts);
    const repliers = pickSpeakers(accounts, hour, "genel", 2, [opener.handle]);
    const useSeries = catalog.series.length > 0 && Math.random() < 0.65;
    const targetSeries = useSeries ? pick(catalog.series.slice(0, 15)) : null;
    const existingTitles = spaces.filter((s) => s.kind !== "room").map((s) => s.title);

    const aiPlan = await generateAiNewThread({ opener, repliers, targetSeries, existingTitles });
    const engine: "ai" | "builtin" = aiPlan ? "ai" : "builtin";
    const plan = aiPlan ?? buildBuiltinNewThread({ opener, repliers, targetSeries, existingTitles });

    if (plan) {
      const tid = await createThread({
        userId: opener.userId,
        seriesId: plan.seriesId,
        kind: "discussion",
        title: plan.title,
        body: plan.body,
        spoilerUpTo: null,
      });
      let queued = 0;
      const target: Target = { key: `t${tid}`, kind: "t", id: tid };
      for (const rep of plan.replies) {
        const acc = byHandle.get(rep.handle);
        if (!acc) continue;
        await enqueueStep({
          personaUserId: acc.userId,
          target,
          body: rep.body,
          runAfter: new Date(now.getTime() + rep.delaySec * 1000),
        });
        queued++;
      }
      const summary = `@${opener.handle} yeni konu açtı: "${plan.title}" (${queued} cevap kuyrukta)`;
      await recordRun(summary);
      return { ok: true, action: "new_thread", engine, target: target.key, posted: 1, queued, summary };
    }
    action = "dialogue";
  }

  // --- Hedef sohbet alanını seç (tüm alanlara dengeli dağılım: odalar + başlıklar + haberler) ---
  let chosenSpace: ChatSpace;
  if (action === "reply_human" && unansweredHuman) {
    chosenSpace = unansweredHuman;
  } else {
    // Son 20 dakikada zaten bir bot yazdıysa başka bir alanı tercih et.
    const cool = spaces.filter((sp) => !(sp.lastByBot && now.getTime() - sp.lastAt < 20 * 60_000));
    const candidates = cool.length ? cool : spaces;
    const weighted = candidates.map((sp) => {
      let w = 1;
      if (sp.kind === "room") w = 2.4; // 5 genel oda ana kalp
      else if (sp.kind === "discussion" || sp.kind === "club" || sp.kind === "release" || sp.kind === "question") w = 1.9;
      else if (sp.kind === "news") w = 1.2; // haber sohbetleri de canlı kalsın
      // Uzun süredir sessiz olan odalara biraz daha şans ver
      const idleHours = Math.max(0, (now.getTime() - sp.lastAt) / 3_600_000);
      w *= 0.7 + Math.min(idleHours, 18) * 0.12;
      return { sp, score: w * (0.3 + Math.random()) };
    });
    chosenSpace = weighted.sort((a, b) => b.score - a.score)[0].sp;
  }

  const history = await recentPostsForTarget(chosenSpace.target, 12);

  // --- Eylem: Sessiz tepki (emoji react) ---
  if (action === "reaction" && history.length > 0) {
    const targetPost = history[history.length - 1];
    const reactors = pickSpeakers(accounts, hour, chosenSpace.roomKey, randInt(1, 2), [targetPost.handle]);
    let added = 0;
    for (const r of reactors) {
      const emoji = pick(r.persona.favReactions);
      if (await reactAsBot({ userId: r.userId, postId: targetPost.id, emoji, targetKey: chosenSpace.target.key })) {
        added++;
      }
    }
    if (added > 0) {
      const summary = `"${chosenSpace.title}" içinde ${added} emoji tepkisi bırakıldı`;
      await recordRun(summary);
      return { ok: true, action: "reaction", engine: "builtin", target: chosenSpace.target.key, posted: 0, queued: 0, summary };
    }
    action = "single";
  }

  // --- Eylem: Kendi aralarında konuşma / tekil yorum / gerçek kullanıcıya yanıt ---
  const remainingCap = force ? 5 : Math.max(1, settings.dailyMessageCap - counts.messages);
  const desiredTurns =
    action === "single"
      ? 1
      : action === "reply_human"
        ? Math.min(2, remainingCap)
        : Math.min(randInt(2, 3), remainingCap);

  const lastHandle = history.at(-1)?.isBot ? [history.at(-1)!.handle] : [];
  const speakers = pickSpeakers(accounts, hour, chosenSpace.roomKey, Math.max(desiredTurns, 2), lastHandle);

  const aiPlan = await generateAiDialogue({
    space: chosenSpace,
    speakers: speakers.slice(0, Math.max(desiredTurns, 2)),
    history,
    catalog,
    turnCount: desiredTurns,
    replyingToHuman: action === "reply_human",
  });
  const engine: "ai" | "builtin" = aiPlan ? "ai" : "builtin";
  const plan = aiPlan ?? buildBuiltinDialogue({
    space: chosenSpace,
    speakers: speakers.slice(0, Math.max(desiredTurns, 2)),
    history,
    catalog,
    usedBodies,
    turnCount: desiredTurns,
    replyingToHuman: action === "reply_human",
  });

  if (!plan || !plan.messages.length) {
    return { ok: true, skipped: "no_content", posted: 0, queued: 0, summary: "Uygun yeni içerik üretilemedi." };
  }

  // İlk mesaj hemen yayınlanır; opsiyonel olarak fırsatlar odasında manga kartı veya nadiren çıkartma eklenebilir.
  const first = plan.messages[0];
  const firstAcc = byHandle.get(first.handle) ?? speakers[0];
  let firstMedia: Media[] | null = null;
  if (chosenSpace.roomKey === "firsatlar" && catalog.deals.length && Math.random() < 0.25) {
    const d = catalog.deals.find((x) => first.body.toLocaleLowerCase("tr").includes(x.seriesTitle.toLocaleLowerCase("tr")));
    if (d) {
      firstMedia = [{
        t: "manga",
        href: `/manga/${d.volumeSlug}`,
        title: `${d.seriesTitle} ${volumeShort(d.volumeNumber, d.volumeLabel)}`,
        sub: d.publisher,
        cover: d.cover,
      }];
    }
  } else if (plan.messages.length === 1 && firstAcc.persona.favStickers.length && Math.random() < 0.08) {
    const stk = pick(firstAcc.persona.favStickers);
    if (isValidSticker(stk)) firstMedia = [{ t: "stk", id: stk }];
  }

  const firstReplyTo = first.replyToPrev && history.length ? history[history.length - 1].id : null;
  const firstId = await postAsBot({
    account: firstAcc,
    target: chosenSpace.target,
    body: first.body,
    replyTo: firstReplyTo,
    media: firstMedia,
  });

  if (!firstId) {
    return { ok: true, skipped: "post_blocked", posted: 0, queued: 0, summary: "Hedef kilitli veya mesaj reddedildi." };
  }

  // Sonraki mesajları doğal gecikmelerle kuyruğa koy (aynı kişinin 2. mesajı 4-14 sn sonra, farklı kişi 30-140 sn sonra).
  let queued = 0;
  let offsetSec = 0;
  const maxExtra = Math.max(0, remainingCap - 1);
  for (let i = 1; i < plan.messages.length && queued < maxExtra; i++) {
    const step = plan.messages[i];
    const prev = plan.messages[i - 1];
    const acc = byHandle.get(step.handle) ?? speakers[i % speakers.length];
    const sameAsPrev = step.handle === prev.handle;
    offsetSec += sameAsPrev
      ? Math.min(16, Math.max(4, step.delaySec ?? randInt(5, 11)))
      : Math.max(30, step.delaySec ?? randInt(40, 125));
    await enqueueStep({
      personaUserId: acc.userId,
      target: chosenSpace.target,
      body: step.body,
      // İlk mesaja doğrudan farklı bir kişi cevap veriyorsa alıntıla; aynı kişinin 2. mesajında veya daha sonraki cevaplarda yanlış mesajı alıntılama.
      replyToPostId: !sameAsPrev && i === 1 && step.replyToPrev ? firstId : null,
      runAfter: new Date(now.getTime() + offsetSec * 1000),
    });
    queued++;
  }

  // Planlanan tepki varsa onu da 20–75 saniye sonraya kuyruğa koy.
  if (plan.reaction) {
    const rxAcc = byHandle.get(plan.reaction.handle);
    if (rxAcc && rxAcc.userId !== firstAcc.userId) {
      await enqueueStep({
        personaUserId: rxAcc.userId,
        target: chosenSpace.target,
        reactionPostId: firstId,
        reactionEmoji: plan.reaction.emoji,
        runAfter: new Date(now.getTime() + randInt(20, 75) * 1000),
      });
    }
  }

  const summary = `"${chosenSpace.title}" (${engine === "ai" ? "AI" : "yerleşik"}): @${firstAcc.handle} yazdı${queued ? `, +${queued} devam mesajı kuyrukta` : ""}`;
  await recordRun(summary);
  return { ok: true, action, engine, target: chosenSpace.target.key, posted: 1, queued, summary };
}

async function recordRun(summary: string) {
  await rows(sql`
    UPDATE community_bot_settings SET last_run_at = now(), last_summary = ${summary.slice(0, 280)}, updated_at = now()
    WHERE id = 1 RETURNING id`);
}

/* ---------- Yönetim Paneli Özeti ---------- */

export async function getBotOverview(): Promise<BotOverview> {
  const [settings, cfg, counts, queueRow, profileTotals, members] = await Promise.all([
    getBotSettings(),
    getAiConfig(),
    todayBotCounts(),
    rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM community_bot_queue WHERE sent_at IS NULL`),
    rows<{ likes: number; follows: number }>(sql`
      SELECT
        (SELECT count(*)::int FROM shelf_likes l JOIN community_bot_personas bp ON bp.user_id = l.user_id) AS likes,
        (SELECT count(*)::int FROM shelf_follows f JOIN community_bot_personas bp ON bp.user_id = f.follower_id) AS follows`),
    rows<{
      key: string; handle: string; shelfPublic: boolean; posts: number; threads: number;
      likes: number; followers: number; views: number; lastSpokeAt: string | null;
    }>(sql`
      SELECT bp.persona_key AS key, u.handle, u.shelf_public AS "shelfPublic", u.shelf_views AS views,
             (SELECT count(*)::int FROM posts p WHERE p.user_id = bp.user_id AND NOT p.hidden) AS posts,
             (SELECT count(*)::int FROM threads t WHERE t.user_id = bp.user_id AND NOT t.hidden) AS threads,
             (SELECT count(*)::int FROM shelf_likes l WHERE l.shelf_user_id = bp.user_id) AS likes,
             (SELECT count(*)::int FROM shelf_follows f WHERE f.followed_user_id = bp.user_id) AS followers,
             bp.last_spoke_at::text AS "lastSpokeAt"
      FROM community_bot_personas bp JOIN users u ON u.id = bp.user_id
      ORDER BY bp.created_at ASC`),
  ]);

  return {
    settings,
    aiReady: cfg.configured,
    aiLabel: cfg.configured ? `${cfg.providerLabel} (${cfg.model})` : "Yerleşik katalog motoru",
    todayMessages: counts.messages,
    todayThreads: counts.threads,
    pendingQueue: queueRow[0]?.n ?? 0,
    totalShelfLikes: profileTotals[0]?.likes ?? 0,
    totalShelfFollows: profileTotals[0]?.follows ?? 0,
    members: members.map((m) => ({
      ...m,
      summary: BOT_BY_KEY.get(m.key)?.summary ?? "",
    })),
  };
}
