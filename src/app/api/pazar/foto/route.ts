import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { allow, currentUser } from "@/lib/auth";
import { COVER_DIR } from "@/lib/covers";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

const PHOTO_DIR = path.join(/*turbopackIgnore: true*/ COVER_DIR, "ilan");

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin || URL.parse(origin)?.host !== req.headers.get("host")) {
    return json({ error: "Geçersiz istek." }, 403);
  }
  const u = await currentUser();
  if (!u) return json({ error: "Fotoğraf yüklemek için giriş yapmalısın." }, 401);
  if (!allow(`foto:${u.id}`, 300, 15)) return json({ error: "Çok sık fotoğraf yüklüyorsun, biraz bekle." }, 429);

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return json({ error: "Görsel dosyası bulunamadı." }, 400);
  if (file.size === 0 || file.size > 6 * 1024 * 1024) {
    return json({ error: "Görsel 6 MB'dan küçük olmalı." }, 413);
  }

  try {
    const raw = Buffer.from(await file.arrayBuffer());
    const webp = await sharp(raw)
      .rotate()
      .resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();

    await mkdir(PHOTO_DIR, { recursive: true });
    const name = `ilan-${randomBytes(10).toString("hex")}.webp`;
    await writeFile(path.join(/*turbopackIgnore: true*/ PHOTO_DIR, name), webp);
    return json({ ok: true, url: `/api/pazar/foto/${name}` });
  } catch {
    return json({ error: "Geçersiz görsel biçimi (JPG, PNG veya WebP yükle)." }, 422);
  }
}
