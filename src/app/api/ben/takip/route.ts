import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, rows } from "@/db/client";
import { shelfFollows } from "@/db/schema";
import { sameOrigin } from "@/lib/api";
import { allow, currentUser } from "@/lib/auth";
import { isValidHandle } from "@/lib/community-shared";
import { followedShelves } from "@/db/queries";
import { notify } from "@/lib/notify";

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Giriş gerekli" }, { status: 401 });
  const list = await followedShelves(user.id);
  return NextResponse.json({ items: list });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Geçersiz istek" }, { status: 403 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Takip etmek için giriş yapmalısın." }, { status: 401 });
  // Her takip karşı tarafa bildirim gönderir; takip et / bırak döngüsüyle bildirim yağdırılamasın.
  if (!allow(`takip:${user.id}`, 30, 10)) return NextResponse.json({ error: "Çok sık denedin, biraz bekle." }, { status: 429 });

  let body: { handle?: unknown; follow?: unknown };
  try {
    body = (await req.json()) as { handle?: unknown; follow?: unknown };
  } catch {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }

  const handle = typeof body.handle === "string" ? body.handle.trim().toLowerCase() : "";
  if (!isValidHandle(handle)) {
    return NextResponse.json({ error: "Geçersiz kitaplık kullanıcı adı" }, { status: 400 });
  }

  const [target] = await rows<{ id: string }>(
    sql`SELECT id FROM users WHERE handle = ${handle} AND shelf_public = true LIMIT 1`,
  );
  if (!target) return NextResponse.json({ error: "Herkese açık kitaplık bulunamadı." }, { status: 404 });
  if (target.id === user.id) {
    return NextResponse.json({ error: "Kendi kitaplığını takip edemezsin." }, { status: 400 });
  }

  const follow = Boolean(body.follow);
  const db = await getDb();
  if (follow) {
    const added = await db
      .insert(shelfFollows)
      .values({ followerId: user.id, followedUserId: target.id })
      .onConflictDoNothing()
      .returning({ id: shelfFollows.followerId });
    if (added.length) {
      const who = user.handle ? `@${user.handle}` : "Bir okur";
      await notify(target.id, "follow", `${who} kitaplığını takip etmeye başladı`, user.handle && user.shelfPublic ? `/raf/${user.handle}` : `/raf/${handle}`, { actorId: user.id });
    }
  } else {
    await db
      .delete(shelfFollows)
      .where(and(eq(shelfFollows.followerId, user.id), eq(shelfFollows.followedUserId, target.id)));
  }

  const [cnt] = await rows<{ n: number }>(
    sql`SELECT count(*)::int AS n FROM shelf_follows WHERE followed_user_id = ${target.id}`,
  );
  return NextResponse.json({ ok: true, following: follow, followerCount: cnt?.n ?? 0 });
}
