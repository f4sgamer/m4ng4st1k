"use client";
import { useEffect, useState } from "react";
import { downloadPack, ensureFreshPack } from "@/lib/offline-pack-client";

type State = { count: number; at: string } | null;

/** Barkod sayfasında çevrimdışı fiyat listesinin durumunu gösterir; çevrimiçiyken otomatik indirir/yeniler. */
export function OfflinePackStatus() {
  const [pack, setPack] = useState<State>(null);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState(false);

  useEffect(() => {
    let alive = true;
    ensureFreshPack()
      .then((p) => { if (alive) setPack(p ? { count: p.items.length, at: p.at } : null); })
      .finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
  }, []);

  const refresh = async () => {
    setBusy(true);
    setErr(false);
    try {
      const p = await downloadPack();
      setPack({ count: p.items.length, at: p.at });
    } catch { setErr(true); } finally { setBusy(false); }
  };

  const when = pack
    ? new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(pack.at))
    : null;

  return (
    <div className="mt-4 flex max-w-lg flex-wrap items-center gap-x-3 gap-y-2 border-l-4 border-[var(--mag-border)] bg-bg px-3.5 py-2.5 text-xs">
      <span className="font-bold">
        {busy && !pack
          ? "Çevrimdışı fiyat listesi indiriliyor…"
          : pack
            ? `İnternetsiz tarama hazır: ${pack.count.toLocaleString("tr-TR")} cildin fiyatı cihazında (${when}).`
            : "İnternetsiz tarama için fiyat listesi henüz indirilmedi."}
      </span>
      <button type="button" onClick={() => void refresh()} disabled={busy} className="glass-btn min-h-8 px-2.5 text-xs">
        {busy ? "İndiriliyor…" : pack ? "Şimdi güncelle" : "İndir"}
      </button>
      {err && <span className="font-bold text-[var(--mag-pk-ink)]">İndirilemedi; internet bağlantını kontrol et.</span>}
    </div>
  );
}
