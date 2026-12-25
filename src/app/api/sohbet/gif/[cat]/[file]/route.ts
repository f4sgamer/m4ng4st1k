import { allow, currentUser } from "@/lib/auth";
import { gifFile } from "@/lib/chat-media";

/** Küçültülmüş GIF kopyası. Kaynaktan indirmeyi yalnızca giriş yapmış kullanıcı (GIF seçici) tetikler. */
export async function GET(_req: Request, { params }: { params: Promise<{ cat: string; file: string }> }) {
  const { cat, file } = await params;
  const id = `${cat}/${file}`;
  let buf = await gifFile(id, false);
  if (!buf) {
    const u = await currentUser();
    if (u && allow(`sohbet-gif-indir:${u.id}`, 200, 10)) buf = await gifFile(id, true);
  }
  if (!buf) return new Response("Bulunamadı", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=2592000, immutable", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex" },
  });
}
