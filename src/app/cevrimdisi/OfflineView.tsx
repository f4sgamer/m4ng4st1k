"use client";
import { useEffect, useState } from "react";
import { FAIR_LIST_KEY, type FairEntry } from "@/components/OfflineFairSync";
import { formatPrice, volumeName } from "@/lib/text";

export function OfflineView() {
  const [fair, setFair] = useState<{ savedAt: string; items: FairEntry[] } | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(FAIR_LIST_KEY);
      if (raw) setFair(JSON.parse(raw));
    } catch { /* bozuk kayıt */ }
    const back = () => window.location.reload();
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, []);

  return (
    <>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={() => window.location.reload()} className="btn-primary text-sm">Tekrar dene</button>
        <a href="/tara" className="glass-btn text-sm">Barkodla fiyat bak</a>
        <a href="/kitapligim" className="glass-btn text-sm">Kitaplığım</a>
        <a href="/" className="glass-btn text-sm">Ana sayfa</a>
      </div>
      {fair && fair.items.length > 0 && (
        <section className="mt-8 border-t-2 border-line pt-5">
          <h2 className="font-display text-xl">Fuar listen ({fair.items.length} eksik cilt)</h2>
          <p className="mt-1 text-xs font-medium text-muted">
            Son kayıt: {new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(fair.savedAt))}
          </p>
          <ul className="mt-3 divide-y divide-line text-sm">
            {fair.items.map((x) => (
              <li key={x.slug} className="flex items-baseline justify-between gap-4 py-2">
                <span className="font-bold">{volumeName(x.series, x.number, x.label)}</span>
                <span className="shrink-0 text-right text-xs">
                  {x.price !== null ? (
                    <>
                      <span className="mag-price text-sm text-price">{formatPrice(x.price)}</span>
                      {x.store && <span className="ml-1 text-muted">({x.store})</span>}
                    </>
                  ) : (
                    <span className="text-muted">Stokta yok</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
