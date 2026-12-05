"use client";
import Link from "next/link";
import { useState } from "react";
import type { AlertRow } from "@/lib/mine";
import { formatPrice, volumeName } from "@/lib/text";

export function AlertList({ list }: { list: AlertRow[] }) {
  const [gone, setGone] = useState<Set<number>>(new Set());
  const [error, setError] = useState("");
  const remove = async (id: number) => {
    const r = await fetch("/api/ben", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "alert", volumeId: id, target: null }),
    }).catch(() => null);
    if (r?.ok) {
      setError("");
      setGone((g) => new Set(g).add(id));
    } else {
      setError("Alarm silinemedi. Tekrar dene.");
    }
  };

  const row = (a: AlertRow) => (
    <li
      key={a.volumeId}
      className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[var(--mag-border)] py-3.5 last:border-b-2"
    >
      <div className="min-w-0 flex-1 basis-56">
        <Link href={`/manga/${a.slug}`} className="font-extrabold hover:underline">
          {volumeName(a.title, a.number, a.label)}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
          <span className={`mag-badge ${a.kind === "stock" ? "mag-badge-info" : "mag-badge-yl"}`}>
            {a.kind === "stock" ? "Stok alarmı" : `Hedef ${formatPrice(a.target)}`}
          </span>
          {a.active ? (
            <span className="font-semibold text-muted">
              Şu an:{" "}
              {a.price === null ? (
                "Stokta yok"
              ) : (
                <span className="mag-price text-sm text-ink">{formatPrice(a.price)}</span>
              )}
            </span>
          ) : (
            <span className="font-bold text-drop">
              {a.kind === "stock"
                ? `${a.hitAt} günü stoka girdi (${formatPrice(a.hitPrice ?? a.price ?? 0)})`
                : `${a.hitAt} günü ${formatPrice(a.hitPrice ?? a.target)} oldu`}
              {a.price !== null && `, şu an ${formatPrice(a.price)}`}
            </span>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={() => remove(a.volumeId)}
        className="glass-btn glass-btn-danger min-h-10 px-3.5 text-xs"
      >
        Sil
      </button>
    </li>
  );

  const left = list.filter((a) => !gone.has(a.volumeId));
  const hit = left.filter((a) => !a.active);
  const wait = left.filter((a) => a.active);

  return (
    <div className="space-y-8">
      {error && (
        <p role="alert" className="border-l-4 border-[var(--mag-cover-bg)] bg-[var(--mag-pk-bg)] px-4 py-3 text-sm font-bold text-[var(--mag-pk-ink)]">
          {error}
        </p>
      )}
      {!left.length && (
        <div className="mag-panel p-8 text-center">
          <p className="text-sm text-muted">
            Alarmın yok. Bir cildin sayfasında &ldquo;Fiyat alarmı kur&rdquo; ya da stokta olmayan ciltlerde &ldquo;Stoka girince haber ver&rdquo; ile takip başlat.
          </p>
          <Link href="/ara?sirala=indirim" className="btn-primary mt-4 text-xs">
            İndirimdeki ciltlere bak →
          </Link>
        </div>
      )}
      {hit.length > 0 && (
        <section>
          <h2 className="mag-section-h2 mb-3">Gerçekleşenler ({hit.length})</h2>
          <ul>{hit.map(row)}</ul>
        </section>
      )}
      {wait.length > 0 && (
        <section>
          <h2 className="mag-section-h2 mb-3">Beklenenler ({wait.length})</h2>
          <ul>{wait.map(row)}</ul>
        </section>
      )}
    </div>
  );
}
