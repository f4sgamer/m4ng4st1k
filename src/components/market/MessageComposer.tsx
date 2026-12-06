"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { sendMessageAction } from "@/app/ikinci-el/actions";
import { Flash, useMarketAction } from "./useMarketAction";

/** Mesaj yazma kutusu; konuşmayı 20 saniyede bir tazeler (yeni gelen mesajlar için). */
export function MessageComposer({ threadId }: { threadId: number }) {
  const router = useRouter();
  const { pending, msg, run, setMsg } = useMarketAction();
  const [body, setBody] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 20_000);
    return () => clearInterval(t);
  }, [router]);
  const send = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!body.trim()) return;
    run(() => sendMessageAction(threadId, body), undefined, (r) => {
      setBody("");
      if (r.masked) setMsg({ err: "Güvenliğin için telefon, e-posta, IBAN veya sosyal medya bilgisi gizlendi. Ödeme ve iletişimi Mangastik üzerinde tut." });
      ref.current?.focus();
    });
  };
  return (
    <form onSubmit={send} className="space-y-2">
      <textarea
        ref={ref}
        rows={3}
        maxLength={1000}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send(); }}
        placeholder="Mesajını yaz… (Ctrl+Enter ile gönder)"
        className="mag-input w-full"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted">Site dışında ödeme isteyenlere dikkat: Mangastik güvencesi yalnızca site içi siparişlerde geçerlidir.</span>
        <button type="submit" disabled={pending || !body.trim()} className="btn-primary text-xs">{pending ? "Gönderiliyor…" : "Gönder"}</button>
      </div>
      <Flash msg={msg} />
    </form>
  );
}
