"use client";
import { Heart } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export function LikeShelfButton({ handle, initialLiked, initialCount, loggedIn, isOwner = false }: {
  handle: string;
  initialLiked: boolean;
  initialCount: number;
  loggedIn: boolean;
  isOwner?: boolean;
}) {
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inner = (
    <>
      <Heart aria-hidden size={14} fill={liked ? "currentColor" : "none"} className="mr-1 inline-block" />
      {count}
    </>
  );

  if (isOwner) return <span className="mag-badge mag-badge-muted shrink-0 px-3 py-2 text-xs" aria-label={`Rafın ${count} beğeni aldı`}>{inner}</span>;
  if (!loggedIn) {
    return (
      <Link href={`/giris?don=${encodeURIComponent(`/raf/${handle}`)}`} className="glass-btn shrink-0 text-xs" aria-label={`@${handle} rafını beğenmek için giriş yap, ${count} beğeni`}>
        {inner}
      </Link>
    );
  }

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/ben/raf-begen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handle, like: !liked }),
      });
      const data = (await res.json()) as { liked?: boolean; likeCount?: number; error?: string };
      if (!res.ok) throw new Error(data.error);
      setLiked(Boolean(data.liked));
      setCount(data.likeCount ?? 0);
    } catch (e) {
      setError((e instanceof Error && e.message) || "Beğeni kaydedilemedi.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="shrink-0">
      <button type="button" disabled={busy} onClick={toggle} aria-pressed={liked} aria-label={`@${handle} rafını beğen, ${count} beğeni`} className={`glass-btn text-xs ${liked ? "glass-btn-active" : ""}`}>
        {inner}
      </button>
      {error && <span role="alert" className="mt-1 block text-[11px]">{error}</span>}
    </span>
  );
}
