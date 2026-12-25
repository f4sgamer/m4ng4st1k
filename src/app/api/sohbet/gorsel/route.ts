import { json, sameOrigin } from "@/lib/api";
import { allow, currentUser } from "@/lib/auth";
import { saveUpload } from "@/lib/chat-media";
import { CHAT } from "@/lib/chat-shared";
import { postingProblem } from "@/lib/community";

/** Sohbete görsel ya da GIF yükler. Görsel yeniden kodlanır; konum gibi gizli bilgiler silinir. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Geçersiz istek." }, 403);
  const u = await currentUser();
  const problem = postingProblem(u);
  if (problem || !u) return json({ error: problem ?? "Giriş yapmalısın." }, 401);
  if (!allow(`sohbet-gorsel:${u.id}`, 40, 60)) return json({ error: "Çok fazla görsel yükledin, biraz bekle." }, 429);
  const max = CHAT.uploadMb * 1024 * 1024;
  if (Number(req.headers.get("content-length") ?? 0) > max + 100_000) return json({ error: `Görsel ${CHAT.uploadMb} MB'dan küçük olmalı.` }, 413);
  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof File) || !file.size) return json({ error: "Görsel bulunamadı." }, 400);
  if (file.size > max) return json({ error: `Görsel ${CHAT.uploadMb} MB'dan küçük olmalı.` }, 413);
  try {
    return json(await saveUpload(u.id, Buffer.from(await file.arrayBuffer())));
  } catch (e) {
    if (e instanceof Error && e.message === "yogun") return json({ error: "Şu an çok yoğun, birazdan tekrar dene." }, 503);
    return json({ error: "Bu dosya açılamadı. JPG, PNG, WebP ya da GIF dene." }, 422);
  }
}
