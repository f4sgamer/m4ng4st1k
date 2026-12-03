"use client";
import { useEffect, useState } from "react";
import { formatPrice } from "@/lib/text";

export type FairEntry = { series: string; number: number; label: string | null; slug: string; price: number | null; store: string | null };
const KEY = "mangastik_fuar_eksikler_v1";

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
    <div className="mt-4">
      <button type="button" onClick={() => setOpen(!open)} className="cursor-pointer border border-line bg-card px-3 py-1.5 text-sm hover:border-accent">
        {open ? "Fuar listesini gizle" : `Çevrimdışı fuar listesi (${items.length} eksik)`}
      </button>
      {savedAt && <span className="ml-3 text-xs text-muted">Cihaza kaydedildi ({savedAt})</span>}
      {open && (
        <div className="mt-3 max-h-80 overflow-y-auto border border-line bg-card p-4 text-sm">
          <p className="mb-2 text-xs text-muted">İnternetin çekmediği kitapçıda veya fuarda fiyat kıyaslamak için bu liste tarayıcında saklanır.</p>
          <ul className="divide-y divide-line">
            {items.map((x) => (
              <li key={x.slug} className="flex justify-between gap-4 py-1.5">
                <span className="font-medium">{x.series} {x.label ?? x.number}. Cilt</span>
                <span className="shrink-0 text-muted">{x.price !== null ? `${formatPrice(x.price)} (${x.store})` : "Stokta yok"}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
