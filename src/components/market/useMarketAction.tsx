"use client";
import { useState, useTransition } from "react";

type Result = { ok: true } | { ok: false; error: string };

/** Server Action çağrısı için bekleme durumu ve kullanıcıya geri bildirim. */
export function useMarketAction() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok?: string; err?: string } | null>(null);
  function run<R extends Result>(fn: () => Promise<R>, okText?: string | ((r: Extract<R, { ok: true }>) => string), onOk?: (r: Extract<R, { ok: true }>) => void) {
    setMsg(null);
    start(async () => {
      try {
        const r = await fn();
        if (r.ok) {
          const good = r as Extract<R, { ok: true }>;
          if (okText) setMsg({ ok: typeof okText === "function" ? okText(good) : okText });
          onOk?.(good);
        } else {
          setMsg({ err: (r as { error: string }).error });
        }
      } catch {
        setMsg({ err: "Bağlantı hatası, tekrar dene." });
      }
    });
  }
  return { pending, msg, setMsg, run };
}

export function Flash({ msg }: { msg: { ok?: string; err?: string } | null }) {
  if (!msg) return null;
  return msg.err ? (
    <p role="alert" className="border-l-4 border-[var(--mag-cover-bg)] bg-[var(--mag-pk-bg)] px-3.5 py-2.5 text-xs font-bold text-[var(--mag-pk-ink)]">{msg.err}</p>
  ) : msg.ok ? (
    <p role="status" className="border-l-4 border-[var(--c-drop)] bg-[var(--mag-gn-bg)] px-3.5 py-2.5 text-xs font-bold text-[var(--mag-gn-ink)]">{msg.ok}</p>
  ) : null;
}
