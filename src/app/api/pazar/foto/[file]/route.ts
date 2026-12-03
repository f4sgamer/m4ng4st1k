import { readFile } from "node:fs/promises";
import path from "node:path";
import { COVER_DIR } from "@/lib/covers";

const PHOTO_DIR = path.join(/*turbopackIgnore: true*/ COVER_DIR, "ilan");

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!/^ilan-[0-9a-f]{16,32}\.webp$/.test(file)) {
    return new Response("Bulunamadı", { status: 404 });
  }
  try {
    const buf = await readFile(path.join(/*turbopackIgnore: true*/ PHOTO_DIR, file));
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Bulunamadı", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
}
