import { json } from "@/lib/api";
import { allow, clientIp, currentUser } from "@/lib/auth";
import { parseTarget, targetState } from "@/lib/chat";
import { join, present, type BusEvent } from "@/lib/chat-bus";

export const dynamic = "force-dynamic";

/** Canlı bağlantı (Server-Sent Events): yeni mesaj var, biri yazıyor, kimler burada. */
export async function GET(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const t = parseTarget((await params).key);
  const ip = await clientIp();
  if (!t) return json({ error: "Sohbet bulunamadı." }, 404);
  if (!allow(`sohbet-akis:${ip}`, 120, 5)) return json({ error: "Çok sık bağlantı." }, 429);
  const u = await currentUser();
  if (!(await targetState(t, u?.role === "admin"))) return json({ error: "Sohbet bulunamadı." }, 404);

  const enc = new TextEncoder();
  let leave: (() => void) | null = null;
  let beat: ReturnType<typeof setInterval> | undefined;
  const stop = () => { clearInterval(beat); leave?.(); leave = null; };
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      const write = (s: string) => {
        try { c.enqueue(enc.encode(s)); } catch { stop(); }
      };
      const send = ({ type, ...data }: BusEvent) => write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
      leave = join(t.key, { userId: u?.id ?? null, handle: u?.handle ?? null, ip, send });
      if (!leave) { write("retry: 30000\n\n"); c.close(); return; }
      write("retry: 3000\n\n");
      send({ type: "burada", ...present(t.key) });
      beat = setInterval(() => write(": .\n\n"), 25_000);
      req.signal.addEventListener("abort", () => { stop(); try { c.close(); } catch { /* zaten kapalı */ } });
    },
    cancel: stop,
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-store, no-transform", "X-Accel-Buffering": "no", "X-Robots-Tag": "noindex" },
  });
}
