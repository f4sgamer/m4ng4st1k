import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, rows } from "@/db/client";
import { shelfLikes } from "@/db/schema";
import { sameOrigin } from "@/lib/api";
import { allow, currentUser } from "@/lib/auth";
import { isValidHandle } from "@/lib/community-shared";
import { notify } from "@/lib/notify";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Geçersiz istek" }, { status: 403 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Beğenmek için giriş yapmalısın." }, { status: 401 });
  if (!allow(`raf-begen:${user.id}`, 40, 10)) return NextResponse.json({ error: "Çok sık denedin, biraz bekle." }, { status: 429 });

  const body = (await req.json().catch(() => null)) as { handle?: unknown; like?: unknown } | null;
  const handle = typeof body?.handle === "string" ? body.handle.trim().toLowerCase() : "";
  if (!isValidHandle(handle) || typeof body?.like !== "boolean") return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });

  const [target] = await rows<{ id: string }>(sql`SELECT id FROM users WHERE handle = ${handle} AND shelf_public LIMIT 1`);
  if (!target) return NextResponse.json({ error: "Herkese açık kitaplık bulunamadı." }, { status: 404 });
  if (target.id === user.id) return NextResponse.json({ error: "Kendi rafını beğenemezsin." }, { status: 400 });

  const db = await getDb();
  if (body.like) {
    const added = await db.insert(shelfLikes).values({ userId: user.id, shelfUserId: target.id }).onConflictDoNothing().returning({ id: shelfLikes.userId });
    if (added.length) {
      const visible = user.handle && user.shelfPublic;
      await notify(target.id, "shelf_like", `${user.handle ? `@${user.handle}` : "Bir okur"} rafını beğendi`, visible ? `/raf/${user.handle}` : `/raf/${handle}`, { actorId: user.id });
    }
  } else {
    await db.delete(shelfLikes).where(and(eq(shelfLikes.userId, user.id), eq(shelfLikes.shelfUserId, target.id)));
  }
  const [c] = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM shelf_likes WHERE shelf_user_id = ${target.id}`);
  return NextResponse.json({ ok: true, liked: body.like, likeCount: c?.n ?? 0 });
}
