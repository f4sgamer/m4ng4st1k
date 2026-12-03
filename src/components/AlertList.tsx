"use client";
import Link from "next/link";
import { useState } from "react";
import type { AlertRow } from "@/lib/mine";
import { formatPrice, volumeName } from "@/lib/text";

export function AlertList({ list }: { list: AlertRow[] }) {
  const [gone, setGone] = useState<Set<number>>(new Set());
  const [error, setError] = useState("");
  const remove = async (id: number) => {
    const r = await fetch("/api/ben", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "alert", volumeId: id, target: null }) }).catch(() => null);
    if (r?.ok) { setError(""); setGone((g) => new Set(g).add(id)); } else setError("Alarm silinemedi. Tekrar dene.");
  };
  const row = (a: AlertRow) => (
    <li key={a.volumeId} className="flex flex-wrap items-baseline gap-x-5 gap-y-1 border-b border-line py-3">
      <Link href={`/manga/${a.slug}`} className="min-w-0 flex-1 basis-60 font-semibold hover:underline">{volumeName(a.title, a.number, a.label)}</Link>
      <span className="text-sm text-muted">{a.kind === "stock" ? "Stok alarmı" : `Hedef ${formatPrice(a.target)}`}</span>
      {a.active ? (
        <span className="text-sm">Şu an {a.price === null ? "stokta yok" : formatPrice(a.price)}</span>
      ) : (
        <span className="text-sm text-drop">
          {a.kind === "stock"
            ? `${a.hitAt} günü stoka girdi (${formatPrice(a.hitPrice ?? a.price ?? 0)})`
            : `${a.hitAt} günü ${formatPrice(a.hitPrice ?? a.target)} oldu`}
          {a.price !== null && `, şu an ${formatPrice(a.price)}`}
        </span>
      )}
      <button type="button" onClick={() => remove(a.volumeId)} className="cursor-pointer text-sm underline underline-offset-4">Sil</button>
    </li>
  );
  const left = list.filter((a) => !gone.has(a.volumeId)), hit = left.filter((a) => !a.active), wait = left.filter((a) => a.active);
  return (
    <>
      {error && <p role="alert" className="mb-4 text-sm">{error}</p>}
      {!left.length && <p className="text-muted">Alarmın yok. Bir cildin sayfasında “Fiyat alarmı kur” ya da stokta olmayan ciltlerde “Stoka girince haber ver” ile takip başlat.</p>}
      {hit.length > 0 && <section className="mb-10"><h2 className="text-xl font-semibold">Gerçekleşenler</h2><ul>{hit.map(row)}</ul></section>}
      {wait.length > 0 && <section><h2 className="text-xl font-semibold">Beklenenler</h2><ul>{wait.map(row)}</ul></section>}
    </>
  );
}
