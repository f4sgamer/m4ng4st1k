"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { sendMessageAction } from "@/app/ikinci-el/actions";
import { EmojiButton } from "@/components/chat/EmojiButton";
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
      <div className="flex items-end gap-2">
      <EmojiButton area={ref} onInsert={setBody} />
      <textarea
        ref={ref}
        rows={2}
        maxLength={1000}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing && !e.shiftKey && (e.ctrlKey || e.metaKey || !matchMedia("(pointer: coarse)").matches)) { e.preventDefault(); send(); } }}
        placeholder="Mesaj yaz…"
        className="mag-input min-w-0 flex-1"
      />
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted">Site dışında ödeme isteyenlere dikkat: Mangastik güvencesi yalnızca site içi siparişlerde geçerlidir.</span>
        <button type="submit" disabled={pending || !body.trim()} className="btn-primary text-xs">{pending ? "Gönderiliyor…" : "Gönder"}</button>
      </div>
      <Flash msg={msg} />
    </form>
  );
}
