import { sql, type SQL } from "drizzle-orm";
import { rows } from "@/db/client";
import { COVER } from "@/db/queries";
import { allow, type User } from "./auth";
import { isHere, publish } from "./chat-bus";
import { dropUploads, gifSize } from "./chat-media";
import {
  CHAT, ROOMS, isEmoji, looksSpoiler, mentions, snippet, type ChatMsg, type Media, type MediaInput, type MsgPage, type RoomItem,
} from "./chat-shared";
import { MODERATION_MESSAGE, cleanText, moderate } from "./community-shared";
import { postingProblem } from "./community";
import { notify } from "./notify";
import { volumeShort } from "./text";

/* ---------- Hedef: başlık/oda ("t12") ya da haber ("n34") ---------- */

export type Target = { key: string; kind: "t" | "n"; id: number };
export function parseTarget(key: string): Target | null {
  const m = /^([tn])([1-9]\d{0,9})$/.exec(key);
  const id = m ? Number(m[2]) : 0;
  return m && id < 2_147_483_647 ? { key, kind: m[1] as "t" | "n", id } : null;
}
const col = (t: Target): SQL => (t.kind === "t" ? sql`p.thread_id = ${t.id}` : sql`p.news_id = ${t.id}`);

export type TargetState = { ok: boolean; locked: boolean; title: string; ownerId: string | null; kind: string; seriesId: number | null; href: string };
export async function targetState(t: Target, admin = false): Promise<TargetState | null> {
  if (t.kind === "n") {
    const [n] = await rows<{ slug: string; title: string }>(sql`SELECT slug, title FROM news_items WHERE id = ${t.id}`);
    return n ? { ok: true, locked: false, title: n.title, ownerId: null, kind: "news", seriesId: null, href: `/haberler/${n.slug}` } : null;
  }
  const [x] = await rows<{ title: string; locked: boolean; hidden: boolean; userId: string | null; kind: string; seriesId: number | null }>(sql`
    SELECT title, locked, hidden, user_id AS "userId", kind, series_id AS "seriesId" FROM threads WHERE id = ${t.id}`);
  if (!x || (x.hidden && !admin)) return null;
  return { ok: true, locked: x.locked, title: x.title, ownerId: x.userId, kind: x.kind, seriesId: x.seriesId, href: `/tartisma/${t.id}` };
}

/* ---------- Mesajları okuma ---------- */

type Row = {
  id: number; userId: string; handle: string; pub: boolean; staff: boolean; body: string; sp: number | null; at: number; edited: boolean;
  hidden: boolean; media: Media[] | null; own: number;
  reId: number | null; reUser: string | null; reHandle: string | null; reBody: string | null; reSp: number | null; reMedia: Media[] | null; reHidden: boolean | null;
};

async function fetchMsgs(t: Target, viewerId: string | null, seriesId: number | null, where: SQL, limit: number, asc: boolean): Promise<ChatMsg[]> {
  const list = await rows<Row>(sql`
    SELECT p.id, p.user_id AS "userId", u.handle, u.shelf_public AS pub, u.role = 'admin' AS staff, p.body, p.spoiler_up_to AS sp,
           (extract(epoch FROM p.created_at) * 1000)::float8 AS at, p.edited_at IS NOT NULL AS edited, p.hidden, p.media,
           ${seriesId ? sql`(SELECT count(*)::int FROM collection_items c JOIN volumes v ON v.id = c.volume_id WHERE c.user_id = p.user_id AND v.series_id = ${seriesId})` : sql`0`} AS own,
           q.id AS "reId", q.user_id AS "reUser", qu.handle AS "reHandle", q.body AS "reBody", q.spoiler_up_to AS "reSp", q.media AS "reMedia", q.hidden AS "reHidden"
    FROM posts p JOIN users u ON u.id = p.user_id
    LEFT JOIN posts q ON q.id = p.reply_to LEFT JOIN users qu ON qu.id = q.user_id
    WHERE ${col(t)} AND u.handle IS NOT NULL AND ${where}
    ORDER BY p.id ${asc ? sql`ASC` : sql`DESC`} LIMIT ${limit}`);
  if (!list.length) return [];
  const rx = await rows<{ postId: number; e: string; n: number; me: boolean; who: string[] }>(sql`
    SELECT r.post_id AS "postId", r.emoji AS e, count(*)::int AS n, ${viewerId ? sql`bool_or(r.user_id = ${viewerId}::uuid)` : sql`false`} AS me,
           (array_agg(coalesce(u.handle, '?') ORDER BY r.created_at))[1:8] AS who
    FROM post_reactions r JOIN users u ON u.id = r.user_id
    WHERE r.post_id IN (${sql.join(list.map((p) => sql`${p.id}`), sql`, `)})
    GROUP BY r.post_id, r.emoji ORDER BY min(r.created_at)`);
  // Map.groupBy kullanma: canlı sunucudaki Node 20'de yok.
  const by = new Map<number, typeof rx>();
  for (const r of rx) by.set(r.postId, [...(by.get(r.postId) ?? []), r]);
  const out = list.map((p): ChatMsg => ({
    id: p.id, handle: p.handle, pub: p.pub, staff: p.staff, mine: p.userId === viewerId, at: Math.round(p.at), own: p.own,
    // Silinen ya da kaldırılan mesajın içeriği tarayıcıya hiç gitmez.
    del: p.hidden, body: p.hidden ? "" : p.body, sp: p.hidden ? null : p.sp, edited: p.edited && !p.hidden, media: p.hidden ? [] : p.media ?? [],
    re: p.reId && p.reHandle && !p.hidden
      ? { id: p.reId, handle: p.reHandle, mine: p.reUser === viewerId, text: p.reHidden ? "Bu mesaj silindi" : snippet(p.reBody ?? "", p.reMedia, p.reSp) }
      : null,
    rx: p.hidden ? [] : (by.get(p.id) ?? []).map(({ e, n, me, who }) => ({ e, n, me, who })),
  }));
  return asc ? out : out.reverse();
}

const nowMs = async () => Math.floor((await rows<{ n: number }>(sql`SELECT (extract(epoch FROM now()) * 1000)::float8 AS n`))[0].n);
// Eskiden silinmiş mesajların yer tutucuları ilk açılışta kalabalık etmesin.
const VISIBLE = sql`(NOT p.hidden OR p.deleted_at > now() - interval '1 day')`;

/** İlk açılış: en yeni mesajlar. */
export async function latest(t: Target, viewerId: string | null, seriesId: number | null, limit = 60): Promise<MsgPage> {
  const cursor = await nowMs();
  const items = await fetchMsgs(t, viewerId, seriesId, VISIBLE, limit + 1, false);
  return { items: items.slice(-limit), more: items.length > limit, cursor };
}

/** Daha eski mesajlar. `until` verilirse o mesaja kadar (alıntıya/bildirime atlama) boşluksuz getirir. */
export async function older(t: Target, viewerId: string | null, seriesId: number | null, before: number, until: number | null): Promise<MsgPage> {
  const limit = until ? 600 : 50;
  const where = until ? sql`p.id < ${before} AND p.id >= ${until - 20} AND ${VISIBLE}` : sql`p.id < ${before} AND ${VISIBLE}`;
  const items = await fetchMsgs(t, viewerId, seriesId, where, limit + 1, false);
  const page = items.slice(-limit);
  let more = items.length > limit;
  if (until) {
    const first = page[0]?.id ?? before;
    const [x] = await rows<{ x: boolean }>(sql`SELECT EXISTS (SELECT 1 FROM posts p WHERE ${col(t)} AND p.id < ${first} AND ${VISIBLE}) AS x`);
    more = x.x;
  }
  return { items: page, more, cursor: 0 };
}

/** Son kontrolden bu yana eklenen, düzenlenen, silinen ya da tepki alan mesajlar (birkaç saniye örtüşmeli). */
export async function changed(t: Target, viewerId: string | null, seriesId: number | null, since: number): Promise<MsgPage> {
  const cursor = await nowMs();
  const from = Math.max(since - 4000, cursor - 2 * 86_400_000);
  const items = await fetchMsgs(t, viewerId, seriesId, sql`p.updated_at > to_timestamp(${from / 1000}::float8)`, 200, true);
  return { items, more: items.length >= 200, cursor };
}

/* ---------- Oda listesi ---------- */

const g = globalThis as unknown as { __sohbetOdaKuruldu?: Promise<unknown> };
/** Genel odalar yoksa açar (süreç başına bir kez denenir). */
export function ensureRooms(): Promise<unknown> {
  return (g.__sohbetOdaKuruldu ??= (async () => {
    for (const r of ROOMS) {
      await rows(sql`INSERT INTO threads (kind, room_key, icon, title, body) VALUES ('room', ${r.key}, ${r.icon}, ${r.title}, ${r.body})
        ON CONFLICT (room_key) DO UPDATE SET icon = EXCLUDED.icon, title = EXCLUDED.title, body = EXCLUDED.body RETURNING id`);
    }
  })().catch((e) => { g.__sohbetOdaKuruldu = undefined; throw e; }));
}

/** Yan listedeki sohbetler: genel odalar, katıldıkların, hareketli ve yeni açılanlar. `q` verilirse başlık/seri adında arar. */
export async function roomList(viewerId: string | null, q = ""): Promise<RoomItem[]> {
  await ensureRooms();
  const uid = viewerId ? sql`${viewerId}::uuid` : sql`NULL::uuid`;
  const like = `%${q.toLocaleLowerCase("tr").replace(/[\\%_]/g, "\\$&")}%`;
  const scope = q
    ? sql`(lower(t.title) LIKE ${like} OR lower(s.title) LIKE ${like})`
    : sql`(t.kind = 'room' OR t.pinned OR t.post_count > 0 OR r.user_id IS NOT NULL OR t.user_id = ${uid} OR t.created_at > now() - interval '10 days')`;
  const list = await rows<{
    id: number; kind: string; icon: string | null; title: string; series: string | null; volNo: number | null; volLabel: string | null; cover: string | null;
    lastHandle: string | null; lastBody: string | null; lastSp: number | null; lastMedia: Media[] | null; at: number; unread: number;
    muted: boolean; joined: boolean; pinned: boolean; locked: boolean; posts: number;
  }>(sql`
    WITH pick AS (
      SELECT t.*, s.title AS series, r.last_post_id, coalesce(r.muted, false) AS muted, r.user_id IS NOT NULL OR (t.user_id IS NOT NULL AND t.user_id = ${uid}) AS joined
      FROM threads t LEFT JOIN series s ON s.id = t.series_id LEFT JOIN thread_reads r ON r.thread_id = t.id AND r.user_id = ${uid}
      WHERE NOT t.hidden AND ${scope}
      ORDER BY (t.kind = 'room') DESC, (r.user_id IS NOT NULL) DESC, t.pinned DESC, (t.post_count > 0) DESC, t.last_post_at DESC LIMIT 70
    )
    SELECT t.id, t.kind, t.icon, t.title, t.series, vv.number AS "volNo", vv.label AS "volLabel",
           coalesce((SELECT ${COVER} FROM volumes v WHERE v.id = t.volume_id),
                    (SELECT ${COVER} FROM volumes v WHERE v.series_id = t.series_id AND ${COVER} IS NOT NULL ORDER BY v.number LIMIT 1)) AS cover,
           l.handle AS "lastHandle", l.body AS "lastBody", l.spoiler_up_to AS "lastSp", l.media AS "lastMedia",
           (extract(epoch FROM t.last_post_at) * 1000)::float8 AS at,
           CASE WHEN t.last_post_id IS NULL THEN 0 ELSE
             (SELECT count(*)::int FROM (SELECT 1 FROM posts p WHERE p.thread_id = t.id AND p.id > t.last_post_id AND NOT p.hidden AND p.user_id <> ${uid} LIMIT 100) x) END AS unread,
           t.muted, t.joined, t.pinned, t.locked, t.post_count AS posts
    FROM pick t LEFT JOIN volumes vv ON vv.id = t.volume_id
    LEFT JOIN LATERAL (
      SELECT u.handle, p.body, p.spoiler_up_to, p.media FROM posts p JOIN users u ON u.id = p.user_id
      WHERE p.thread_id = t.id AND NOT p.hidden AND u.handle IS NOT NULL ORDER BY p.id DESC LIMIT 1
    ) l ON true
    ORDER BY (t.kind = 'room') DESC, CASE WHEN t.kind = 'room' THEN t.id END, t.last_post_at DESC`);
  return list.map((x) => ({
    id: x.id, kind: x.kind, icon: x.icon, title: x.title, cover: x.cover, at: Math.round(x.at), unread: x.unread, muted: x.muted, joined: x.joined,
    pinned: x.pinned, locked: x.locked, posts: x.posts,
    series: x.series ? (x.volNo !== null ? `${x.series} · ${volumeShort(x.volNo, x.volLabel)}` : x.series) : null,
    last: x.lastHandle ? { handle: x.lastHandle, text: snippet(x.lastBody ?? "", x.lastMedia, x.lastSp, 70) } : null,
  }));
}

export async function threadPrefs(userId: string, threadId: number): Promise<{ lastPostId: number; muted: boolean } | null> {
  const [r] = await rows<{ lastPostId: number; muted: boolean }>(sql`SELECT last_post_id AS "lastPostId", muted FROM thread_reads WHERE user_id = ${userId} AND thread_id = ${threadId}`);
  return r ?? null;
}

/** Odayı gördü: okunmamış sayacı ve bu odaya ait bildirimler temizlenir. */
export async function markRead(userId: string, threadId: number, lastPostId: number) {
  await rows(sql`
    INSERT INTO thread_reads (user_id, thread_id, last_post_id)
    SELECT ${userId}::uuid, t.id, least(${lastPostId}::int, coalesce((SELECT max(id) FROM posts WHERE thread_id = t.id), 0)) FROM threads t WHERE t.id = ${threadId}
    ON CONFLICT (user_id, thread_id) DO UPDATE SET last_post_id = greatest(thread_reads.last_post_id, EXCLUDED.last_post_id), updated_at = now() RETURNING thread_id`);
  await rows(sql`
    UPDATE notifications SET read_at = now() WHERE user_id = ${userId} AND read_at IS NULL
      AND (href = ${`/tartisma/${threadId}`} OR href LIKE ${`/tartisma/${threadId}#%`}) RETURNING id`);
}

export async function setMuted(userId: string, threadId: number, on: boolean) {
  await rows(sql`
    INSERT INTO thread_reads (user_id, thread_id, last_post_id, muted)
    SELECT ${userId}::uuid, t.id, coalesce((SELECT max(id) FROM posts WHERE thread_id = t.id), 0), ${on} FROM threads t WHERE t.id = ${threadId}
    ON CONFLICT (user_id, thread_id) DO UPDATE SET muted = EXCLUDED.muted RETURNING thread_id`);
}

export type Person = { handle: string; pub: boolean };
/** Sohbete yazanlar (en son yazan önce). */
export const people = (t: Target, limit = 40) => rows<Person>(sql`
  SELECT u.handle, u.shelf_public AS pub FROM posts p JOIN users u ON u.id = p.user_id
  WHERE ${col(t)} AND NOT p.hidden AND u.handle IS NOT NULL GROUP BY u.id ORDER BY max(p.id) DESC LIMIT ${limit}`);

/** Etiket önerisi: yalnızca toplulukta yazmış ya da rafını herkese açmış kişiler önerilir. */
export async function suggestPeople(raw: string, exceptId: string): Promise<Person[]> {
  const q = raw.toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 24);
  if (!q) return [];
  return rows<Person>(sql`
    SELECT u.handle, u.shelf_public AS pub FROM users u
    WHERE starts_with(u.handle, ${q}) AND u.id <> ${exceptId}
      AND (u.shelf_public OR EXISTS (SELECT 1 FROM posts p WHERE p.user_id = u.id AND NOT p.hidden))
    ORDER BY length(u.handle), u.handle LIMIT 8`);
}

/* ---------- Yazma ---------- */

type Fail = { error: string; status?: number };
const fail = (error: string, status = 400): Fail => ({ error, status });

/** Sohbet hızında yazmaya izin verir, seli durdurur: dakikada 20, günde 800; ilk 24 saatteki hesaplar 10 dakikada 25, günde 150. */
export async function chatRate(userId: string): Promise<string | null> {
  const [u] = await rows<{ fresh: boolean }>(sql`SELECT created_at > now() - interval '1 day' AS fresh FROM users WHERE id = ${userId}`);
  if (u?.fresh && (!allow(`sohbet-yeni:${userId}`, 25, 10) || !allow(`sohbet-yeni-gun:${userId}`, 150, 1440))) return "Yeni hesaplar ilk gün biraz daha yavaş yazabilir. Birkaç dakika mola ver.";
  if (!allow(`sohbet:${userId}`, 20, 1) || !allow(`sohbet-gun:${userId}`, 800, 1440)) return "Çok hızlı yazıyorsun. Birkaç saniye bekle.";
  return null;
}

/** Tarayıcıdan gelen ekleri veritabanındaki gerçek bilgilerle tamamlar. */
async function resolveMedia(userId: string, input: MediaInput[]): Promise<Media[] | Fail> {
  const out: Media[] = [];
  for (const m of input) {
    if (m.t === "img") {
      const [u] = await rows<{ w: number; h: number }>(sql`SELECT width AS w, height AS h FROM chat_uploads WHERE name = ${m.name} AND user_id = ${userId} AND post_id IS NULL`);
      if (!u) return fail("Görsel bulunamadı, yeniden ekle.");
      out.push({ t: "img", name: m.name, w: u.w, h: u.h });
    } else if (m.t === "gif") {
      const size = await gifSize(m.id);
      if (!size) return fail("Bu GIF şu an alınamıyor, başka birini dene.");
      out.push({ t: "gif", id: m.id, from: m.from ?? null, ...size });
    } else if (m.t === "manga") {
      const [v] = m.kind === "manga"
        ? await rows<{ title: string; sub: string; number: number; label: string | null; cover: string | null }>(sql`
            SELECT s.title, pb.name AS sub, v.number, v.label, ${COVER} AS cover FROM volumes v JOIN series s ON s.id = v.series_id JOIN publishers pb ON pb.id = s.publisher_id WHERE v.slug = ${m.slug}`)
        : await rows<{ title: string; sub: string; number: number | null; label: string | null; cover: string | null }>(sql`
            SELECT s.title, pb.name AS sub, NULL::int AS number, NULL::text AS label,
                   (SELECT ${COVER} FROM volumes v WHERE v.series_id = s.id AND ${COVER} IS NOT NULL ORDER BY v.number LIMIT 1) AS cover
            FROM series s JOIN publishers pb ON pb.id = s.publisher_id WHERE s.slug = ${m.slug}`);
      if (!v) return fail("Manga bulunamadı.");
      out.push({ t: "manga", href: `/${m.kind}/${m.slug}`, title: v.number !== null ? `${v.title} ${volumeShort(v.number, v.label)}` : v.title, sub: v.sub, cover: v.cover });
    } else if (m.t === "anket") {
      const issue = moderate([m.q, ...m.o].join("\n"));
      if (issue) return fail(MODERATION_MESSAGE[issue]);
      out.push(m);
    } else out.push(m);
  }
  return out;
}

export type SendInput = { body: unknown; spoiler: number | null; replyTo: number | null; media: MediaInput[]; nonce: string | null };
const sent = new Map<string, { at: number; id: number }>();

export async function sendMsg(user: User, t: Target, state: TargetState, input: SendInput): Promise<{ id: number; fanout: () => Promise<void> } | Fail> {
  const problem = postingProblem(user);
  if (problem || !user.handle) return fail(problem ?? "Yazmak için giriş yapmalısın.", 403);
  if (state.locked && user.role !== "admin") return fail("Bu sohbet kilitlenmiş.", 403);
  // Bağlantı kopup yeniden denenen mesaj iki kez gönderilmez.
  const nonce = input.nonce ? `${user.id}:${input.nonce}` : null;
  const dup = nonce ? sent.get(nonce) : undefined;
  if (dup) return { id: dup.id, fanout: async () => {} };
  const rate = await chatRate(user.id);
  if (rate) return fail(rate, 429);
  const body = cleanText(input.body, CHAT.body);
  if (!body && !input.media.length) return fail(MODERATION_MESSAGE.empty);
  const issue = body ? moderate(body) : null;
  if (issue) return fail(MODERATION_MESSAGE[issue]);
  const media = await resolveMedia(user.id, input.media);
  if ("error" in media) return media;

  let quoted: { id: number; userId: string } | null = null;
  if (input.replyTo) {
    [quoted] = await rows<{ id: number; userId: string }>(sql`SELECT p.id, p.user_id AS "userId" FROM posts p WHERE p.id = ${input.replyTo} AND ${col(t)} AND NOT p.hidden`);
    quoted ??= null;
  }
  const [p] = await rows<{ id: number }>(sql`
    INSERT INTO posts (user_id, thread_id, news_id, body, spoiler_up_to, reply_to, media)
    VALUES (${user.id}, ${t.kind === "t" ? t.id : null}, ${t.kind === "n" ? t.id : null}, ${body}, ${input.spoiler}, ${quoted?.id ?? null},
            ${media.length ? JSON.stringify(media) : null}::jsonb) RETURNING id`);
  if (nonce) {
    if (sent.size > 5000) for (const [k, v] of sent) if (Date.now() - v.at > 600_000) sent.delete(k);
    sent.set(nonce, { at: Date.now(), id: p.id });
  }
  const names = media.flatMap((m) => (m.t === "img" ? [m.name] : []));
  if (names.length) await rows(sql`UPDATE chat_uploads SET post_id = ${p.id} WHERE user_id = ${user.id} AND name IN (${sql.join(names.map((n) => sql`${n}`), sql`, `)}) RETURNING name`);
  if (t.kind === "t") {
    await rows(sql`UPDATE threads SET post_count = post_count + 1, last_post_at = now() WHERE id = ${t.id} RETURNING id`);
    await markRead(user.id, t.id, p.id);
  }
  publish(t.key);
  const handle = user.handle;
  return { id: p.id, fanout: () => fanout({ id: user.id, handle }, t, state, p.id, body, snippet(body, media, input.spoiler, 80), quoted?.userId ?? null) };
}

/** Bildirimler: etiketlenen, alıntılanan, başlığı açan ve daha önce yazanlar. Odayı o an açık tutanlar rahatsız edilmez. */
async function fanout(me: { id: string; handle: string }, t: Target, state: TargetState, postId: number, body: string, preview: string, quotedId: string | null) {
  const href = `${state.href}#yorum-${postId}`;
  const done = new Set<string>([me.id]);
  const tell = async (id: string, kind: Parameters<typeof notify>[1], text: string, link: string) => {
    if (done.has(id)) return;
    done.add(id);
    if (!isHere(t.key, id)) await notify(id, kind, text, link, { actorId: me.id });
  };
  const tags = mentions(body);
  if (tags.length) {
    const hit = await rows<{ id: string }>(sql`SELECT id FROM users WHERE handle IN (${sql.join(tags.map((h) => sql`${h}`), sql`, `)})`);
    for (const u of hit) await tell(u.id, "mention", `@${me.handle} seni etiketledi: "${preview}"`, href);
  }
  if (quotedId) await tell(quotedId, "quote", `@${me.handle} mesajını alıntıladı: "${preview}"`, href);
  if (state.kind === "room") return;
  const muted = t.kind === "t"
    ? new Set((await rows<{ id: string }>(sql`SELECT user_id AS id FROM thread_reads WHERE thread_id = ${t.id} AND muted`)).map((x) => x.id))
    : new Set<string>();
  if (state.ownerId && !muted.has(state.ownerId)) await tell(state.ownerId, "reply_thread", `"${state.title}" sohbetinde yeni mesaj var`, state.href);
  const others = await rows<{ id: string }>(sql`
    SELECT p.user_id AS id FROM posts p WHERE ${col(t)} AND p.user_id <> ${me.id} AND NOT p.hidden GROUP BY p.user_id ORDER BY max(p.id) DESC LIMIT 15`);
  for (const o of others) if (!muted.has(o.id)) await tell(o.id, t.kind === "t" ? "reply_thread" : "reply_news", `Yazdığın "${state.title}" sohbetinde yeni mesaj var`, state.href);
}

type Owned = { id: number; body: string; sp: number | null; userId: string; threadId: number | null; newsId: number | null; media: Media[] | null; fresh: boolean; locked: boolean | null };
const getOwned = async (id: number) => (await rows<Owned>(sql`
  SELECT p.id, p.body, p.spoiler_up_to AS sp, p.user_id AS "userId", p.thread_id AS "threadId", p.news_id AS "newsId", p.media, p.created_at > now() - ${`${CHAT.editHours} hours`}::interval AS fresh, t.locked
  FROM posts p LEFT JOIN threads t ON t.id = p.thread_id
  WHERE p.id = ${id} AND NOT p.hidden AND p.review_id IS NULL AND coalesce(NOT t.hidden, true)`))[0] ?? null;
const keyOf = (p: { threadId: number | null; newsId: number | null }) => (p.threadId ? `t${p.threadId}` : `n${p.newsId}`);

export async function editMsg(user: User, id: number, raw: unknown): Promise<{ ok: true } | Fail> {
  const p = await getOwned(id);
  if (!p || p.userId !== user.id) return fail("Mesaj bulunamadı.", 404);
  if (!p.fresh) return fail(`Mesajlar ${CHAT.editHours} saat içinde düzenlenebilir.`);
  if (p.locked) return fail("Bu sohbet kilitlenmiş.", 403);
  if (!allow(`sohbet-duzenle:${user.id}`, 30, 10)) return fail("Çok hızlı düzenliyorsun, biraz bekle.", 429);
  const body = cleanText(raw, CHAT.body);
  if (!body && !p.media?.length) return fail(MODERATION_MESSAGE.empty);
  const issue = body ? moderate(body) : null;
  if (issue) return fail(MODERATION_MESSAGE[issue]);
  // Sonradan spoiler eklenen mesajın üstü de kapanır; yazanın bilerek açık bıraktığı mesaja dokunulmaz.
  const sp = p.sp ?? (looksSpoiler(body) && !looksSpoiler(p.body) ? 0 : null);
  await rows(sql`UPDATE posts SET body = ${body}, spoiler_up_to = ${sp}, edited_at = now(), updated_at = now() WHERE id = ${id} RETURNING id`);
  publish(keyOf(p));
  return { ok: true };
}

/** Yazar kendi mesajını kalıcı siler: metin, ek ve dosyalar gider, yerinde "silindi" yazısı kalır. */
export async function deleteMsg(user: User, id: number): Promise<{ ok: true } | Fail> {
  const p = await getOwned(id);
  if (!p || p.userId !== user.id) return fail("Mesaj bulunamadı.", 404);
  await rows(sql`UPDATE posts SET body = '', media = NULL, hidden = true, deleted_at = now(), updated_at = now() WHERE id = ${id} RETURNING id`);
  await rows(sql`DELETE FROM post_reactions WHERE post_id = ${id} RETURNING post_id`);
  const files = await rows<{ name: string }>(sql`DELETE FROM chat_uploads WHERE post_id = ${id} RETURNING name`);
  await dropUploads(files.map((f) => f.name));
  if (p.threadId) await rows(sql`UPDATE threads SET post_count = greatest(post_count - 1, 0) WHERE id = ${p.threadId} RETURNING id`);
  publish(keyOf(p));
  return { ok: true };
}

/** Emoji tepkisi ya da anket oyu ("oy:2"). Ankette kişi başına tek oy vardır. */
export async function react(user: User, id: number, emoji: unknown, on: boolean): Promise<{ ok: true } | Fail> {
  const problem = postingProblem(user);
  if (problem) return fail(problem, 403);
  const p = await getOwned(id);
  if (!p) return fail("Mesaj bulunamadı.", 404);
  if (!allow(`sohbet-tepki:${user.id}`, 80, 5)) return fail("Biraz yavaş.", 429);
  const vote = typeof emoji === "string" ? /^oy:(\d)$/.exec(emoji) : null;
  if (vote) {
    const poll = p.media?.[0];
    if (poll?.t !== "anket" || Number(vote[1]) >= poll.o.length) return fail("Anket bulunamadı.");
    await rows(sql`DELETE FROM post_reactions WHERE post_id = ${id} AND user_id = ${user.id} AND emoji LIKE 'oy:%' RETURNING post_id`);
  } else if (!isEmoji(emoji)) return fail("Bu tepki desteklenmiyor.");
  if (on) {
    if (!vote) {
      const [c] = await rows<{ kinds: number; has: boolean; mine: number }>(sql`
        SELECT count(DISTINCT emoji)::int AS kinds, coalesce(bool_or(emoji = ${emoji as string}), false) AS has, (count(*) FILTER (WHERE user_id = ${user.id}))::int AS mine
        FROM post_reactions WHERE post_id = ${id}`);
      if ((!c.has && c.kinds >= 20) || c.mine >= 8) return fail("Bu mesajda yeterince tepki var.");
    }
    await rows(sql`INSERT INTO post_reactions (post_id, user_id, emoji) VALUES (${id}, ${user.id}, ${emoji as string}) ON CONFLICT DO NOTHING RETURNING post_id`);
  } else if (!vote) await rows(sql`DELETE FROM post_reactions WHERE post_id = ${id} AND user_id = ${user.id} AND emoji = ${emoji as string} RETURNING post_id`);
  await rows(sql`UPDATE posts SET updated_at = now() WHERE id = ${id} RETURNING id`);
  publish(keyOf(p));
  return { ok: true };
}
