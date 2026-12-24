"use client";
import { useEffect, useState } from "react";
import { formatPrice, volumeName } from "@/lib/text";

export type FairEntry = { series: string; number: number; label: string | null; slug: string; price: number | null; store: string | null };
export const FAIR_LIST_KEY = "mangastik_fuar_eksikler_v1";
const KEY = FAIR_LIST_KEY;

/** Kullanıcının eksik cilt listesini fuar/kitapçı için yerel önbelleğe kaydeder. */
export function OfflineFairSync({ items }: { items: FairEntry[] }) {
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      const payload = { savedAt: new Date().toISOString(), items };
      localStorage.setItem(KEY, JSON.stringify(payload));
      setSavedAt(new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit" }).format(new Date()));
    } catch { /* depolama dolu/kapalı */ }
  }, [items]);

  if (!items.length) return null;
  return (
    <div className="mt-4 border-t border-line pt-3.5">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setOpen(!open)} className="glass-btn text-xs">
          {open ? "Fuar listesini gizle" : `Çevrimdışı fuar listesi (${items.length} eksik)`}
        </button>
        {savedAt && <span className="text-xs font-semibold text-muted">Cihaza kaydedildi ({savedAt})</span>}
      </div>
      {open && (
        <div className="mt-3 max-h-80 overflow-y-auto rounded-2xl border border-[var(--glass-border)] bg-bg p-4 text-sm">
          <p className="mb-2.5 text-xs font-medium text-muted">
            İnternetin çekmediği kitapçıda veya fuarda fiyat kıyaslamak için bu liste tarayıcında saklanır.
          </p>
          <ul className="divide-y divide-line">
            {items.map((x) => (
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
        </div>
      )}
    </div>
  );
}
