import { currentUser } from "@/lib/auth";
import { readUpload } from "@/lib/chat-media";

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const buf = await readUpload((await params).file, await currentUser());
  if (!buf) return new Response("Bulunamadı", { status: 404, headers: { "Cache-Control": "no-store" } });
  // "private": kaldırılan görsel aradaki sunucularda yaşamaya devam etmesin.
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=604800", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex" },
  });
}
