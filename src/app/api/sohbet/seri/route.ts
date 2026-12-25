import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { json } from "@/lib/api";
import { currentUser } from "@/lib/auth";

/** Yeni sohbet açarken seçilen serinin kimliği. */
export async function GET(req: Request) {
  if (!(await currentUser())) return json({}, 401);
  const slug = new URL(req.url).searchParams.get("slug") ?? "";
  if (!/^[a-z0-9-]{1,160}$/.test(slug)) return json({}, 400);
  const [s] = await rows<{ id: number }>(sql`SELECT id FROM series WHERE slug = ${slug}`);
  return json(s ?? {}, s ? 200 : 404);
}
