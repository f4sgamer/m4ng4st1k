import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { allow, currentUser } from "@/lib/auth";
import { json, sameOrigin } from "@/lib/api";
import { PHOTO_DIR } from "@/lib/market-photos";

const MAX_BYTES = 6 * 1024 * 1024;

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Geçersiz istek." }, 403);
  const u = await currentUser();
  if (!u) return json({ error: "Fotoğraf yüklemek için giriş yapmalısın." }, 401);
  if (!allow(`foto:${u.id}`, 300, 15)) return json({ error: "Çok sık fotoğraf yüklüyorsun, biraz bekle." }, 429);
  if (!allow(`foto-gun:${u.id}`, 600, 24 * 60)) return json({ error: "Bugünlük fotoğraf sınırına ulaştın." }, 429);
  // Gövde belleğe alınmadan önce boyutuna bakılır.
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 100_000) return json({ error: "Görsel 6 MB'dan küçük olmalı." }, 413);

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return json({ error: "Görsel dosyası bulunamadı." }, 400);
  if (file.size === 0 || file.size > MAX_BYTES) {
    return json({ error: "Görsel 6 MB'dan küçük olmalı." }, 413);
  }

  try {
    const raw = Buffer.from(await file.arrayBuffer());
    const webp = await sharp(raw, { limitInputPixels: 50_000_000 })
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
