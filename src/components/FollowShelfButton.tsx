"use client";
import Link from "next/link";
import { useState } from "react";

export function FollowShelfButton({
  handle,
  initialFollowing,
  initialCount,
  loggedIn,
  isOwner = false,
}: {
  handle: string;
  initialFollowing: boolean;
  initialCount: number;
  loggedIn: boolean;
  isOwner?: boolean;
}) {
  const [following, setFollowing] = useState(initialFollowing);
  const [count, setCount] = useState(initialCount);
  const [busy, setBusy] = useState(false);

  if (isOwner) {
    return (
      <span className="glass-pill inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-muted">
        {count} takipçi · Kendi rafın
      </span>
    );
  }

  if (!loggedIn) {
    return (
      <Link
        href={`/giris?don=${encodeURIComponent(`/raf/${handle}`)}`}
        className="glass-btn rounded-full px-4 py-1.5 text-xs"
      >
        + Kitaplığı takip et ({count})
      </Link>
    );
  }

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    const next = !following;
    try {
      const res = await fetch("/api/ben/takip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handle, follow: next }),
      });
      if (res.ok) {
        const data = (await res.json()) as { following: boolean; followerCount: number };
        setFollowing(data.following);
        setCount(data.followerCount);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      disabled={busy}
      onClick={toggle}
      aria-pressed={following}
      className={`glass-btn rounded-full px-4 py-1.5 text-xs ${following ? "glass-btn-active" : ""}`}
    >
      {following ? `Takip ediliyor ✓ (${count})` : `+ Kitaplığı takip et (${count})`}
    </button>
  );
}
