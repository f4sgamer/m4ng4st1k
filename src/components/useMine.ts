"use client";
import { useCallback, useState } from "react";
import type { AlertSpec, Mine, MineOp } from "@/lib/mine";
import { SHELF_ADDED_EVENT } from "./Motion";

async function post(op: MineOp): Promise<string | null> {
  try {
    const r = await fetch("/api/ben", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(op) });
    return r.ok ? null : ((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? "Kaydedilemedi. Tekrar dene.";
  } catch { return "Bağlantı kurulamadı. Tekrar dene."; }
}

/** Kullanıcının serideki durumu; değişiklik hemen görünür, sunucu kabul etmezse geri alınır. */
export function useMine(initial: Mine | null) {
  const [mine, setMine] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (op: MineOp, change: (m: Mine) => Mine, undo: (m: Mine) => Mine) => {
    setError(null);
    setMine((m) => m && change(m));
    const e = await post(op);
    if (e) { setError(e); setMine((m) => m && undo(m)); }
    else if (op.op === "own" && op.on) dispatchEvent(new Event(SHELF_ADDED_EVENT));
    return e === null;
  }, []);
  const owned = (id: number, on: boolean) => (m: Mine): Mine => ({
    ...m,
    owned: on ? [...new Set([...m.owned, id])] : m.owned.filter((x) => x !== id),
    read: on ? m.read : m.read.filter((x) => x !== id),
    wishlist: on ? m.wishlist.filter((x) => x !== id) : m.wishlist,
  });
  const read = (id: number, on: boolean) => (m: Mine): Mine => ({
    ...m,
    owned: on ? [...new Set([...m.owned, id])] : m.owned,
    read: on ? [...new Set([...m.read, id])] : m.read.filter((x) => x !== id),
    wishlist: on ? m.wishlist.filter((x) => x !== id) : m.wishlist,
  });
  const wish = (id: number, on: boolean) => (m: Mine): Mine => ({
    ...m,
    wishlist: on ? [...new Set([...m.wishlist, id])] : m.wishlist.filter((x) => x !== id),
  });
  const alerts = (id: number, spec: AlertSpec | null) => (m: Mine): Mine => {
    const { [id]: _, ...rest } = m.alerts;
    return { ...m, alerts: spec === null ? rest : { ...rest, [id]: spec } };
  };
  return {
    mine, error, clearError: () => setError(null),
    setOwned: (id: number, on: boolean) => { const prev = mine; return run({ op: "own", volumeId: id, on }, owned(id, on), () => prev ?? mine!); },
    setRead: (id: number, on: boolean) => { const prev = mine; return run({ op: "read", volumeId: id, on }, read(id, on), () => prev ?? mine!); },
    setWish: (id: number, on: boolean) => run({ op: "wish", volumeId: id, on }, wish(id, on), wish(id, !on)),
    setFavorite: (seriesId: number, on: boolean) => run({ op: "favorite", seriesId, on }, (m) => ({ ...m, favorite: on }), (m) => ({ ...m, favorite: !on })),
    setAlert: (id: number, t: number | null, kind: "price" | "stock" = "price") => {
      const old = mine?.alerts[id] ?? null;
      const next: AlertSpec | null = t === null && kind !== "stock" ? null : { kind, target: t ?? 0 };
      return run({ op: "alert", volumeId: id, target: next ? next.target : null, kind }, alerts(id, next), alerts(id, old));
    },
  };
}
export type MineApi = ReturnType<typeof useMine>;
