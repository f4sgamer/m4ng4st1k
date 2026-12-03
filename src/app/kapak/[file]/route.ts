import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { COVER_DIR } from "@/lib/covers";

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!/^\d+-[0-9a-f]{8}(-k)?\.webp$/.test(file)) return new Response("Bulunamadı", { status: 404 });
  try {
    const small = file.endsWith("-k.webp");
    const full = await readFile(path.join(/*turbopackIgnore: true*/ COVER_DIR, file.replace("-k", "")));
    const body = small ? await sharp(full).resize({ width: 280 }).webp({ quality: 74 }).toBuffer() : full;
    return new Response(new Uint8Array(body), {
      headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return new Response("Bulunamadı", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
}
