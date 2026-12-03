"use client";
import { useCallback, useState } from "react";
import type { Mine, MineOp } from "@/lib/mine";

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
    return e === null;
  }, []);
  const owned = (id: number, on: boolean) => (m: Mine): Mine => ({ ...m, owned: on ? [...new Set([...m.owned, id])] : m.owned.filter((x) => x !== id) });
  const alerts = (id: number, t: number | null) => (m: Mine): Mine => {
    const { [id]: _, ...rest } = m.alerts;
    return { ...m, alerts: t === null ? rest : { ...rest, [id]: t } };
  };
  return {
    mine, error, clearError: () => setError(null),
    setOwned: (id: number, on: boolean) => run({ op: "own", volumeId: id, on }, owned(id, on), owned(id, !on)),
    setFavorite: (seriesId: number, on: boolean) => run({ op: "favorite", seriesId, on }, (m) => ({ ...m, favorite: on }), (m) => ({ ...m, favorite: !on })),
    setAlert: (id: number, t: number | null) => { const old = mine?.alerts[id] ?? null; return run({ op: "alert", volumeId: id, target: t }, alerts(id, t), alerts(id, old)); },
  };
}
export type MineApi = ReturnType<typeof useMine>;
