import type { MineOp } from "@/lib/mine";
import { SHELF_ADDED_EVENT } from "../Motion";

/** Kitaplık işlemi gönderir; hata varsa kullanıcıya gösterilecek metni döner. */
export async function sendOp(op: MineOp): Promise<string | null> {
  try {
    const r = await fetch("/api/ben", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(op) });
    if (!r.ok) return ((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? "Kaydedilemedi. Tekrar dene.";
    if (op.op === "own" && op.on) dispatchEvent(new Event(SHELF_ADDED_EVENT));
    return null;
  } catch {
    return "Bağlantı kurulamadı. Tekrar dene.";
  }
}
