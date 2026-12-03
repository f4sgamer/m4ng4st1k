import Link from "next/link";
import type { VolumeCard } from "@/db/queries";
import { formatPrice, volumeName } from "@/lib/text";
import { Cover } from "./Cover";

export function MangaCard({ v, note, eager, showShip }: { v: VolumeCard; eager?: boolean; note?: number; showShip?: boolean }) {
  const badge = v.isAllTimeLow ? { text: "Tarihi dip", cls: "bg-[#15803d] text-white" }
    : v.isLow90d ? { text: "90 gün dibi", cls: "bg-[#15803d] text-white" }
    : v.restocked ? { text: "Stoka döndü", cls: "bg-[#1d4ed8] text-white" }
    : v.oop ? { text: "Baskısı tükenmiş", cls: "bg-[#1c1917]/90 text-[#f4efe8]" }
    : null;
  return (
    <Link href={`/manga/${v.slug}`} prefetch={false} className="glass-card group relative flex flex-col p-2.5">
      <div className="relative overflow-hidden rounded-xl">
        <Cover title={v.seriesTitle} number={v.number} url={v.coverUrl} eager={eager} out={v.price === null} borrowed={v.borrowed} />
        {badge && <span className={`absolute top-2 left-2 z-10 rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-sm ${badge.cls}`}>{badge.text}</span>}
      </div>
      <div className="flex flex-1 flex-col px-1 pt-2.5">
        <h3 className="line-clamp-2 text-[0.94rem] leading-snug font-semibold group-hover:text-accent2">{volumeName(v.seriesTitle, v.number, v.label)}</h3>
        <p className="mt-0.5 truncate text-xs text-muted">{v.publisher}</p>
        <div className="mt-auto pt-2.5">
          {v.price === null ? <p className="text-sm font-semibold text-muted">{v.oop ? "Baskısı tükenmiş" : "Stokta yok"}</p> : (
            <>
              <p className="font-mono text-lg font-bold tracking-tight text-price">{formatPrice(v.price)}</p>
              {showShip && v.shipTotal !== null && <p className="text-xs text-muted">Kargo dahil {formatPrice(v.shipTotal)}</p>}
              {note ? <p className="text-xs font-medium text-drop">Etiketten %{note} ucuz</p> : null}
              <p className="truncate text-xs text-muted">{v.store}{v.storeCount > 1 && ` · ${v.storeCount} mağaza`}</p>
            </>
          )}
        </div>
      </div>
    </Link>
  );
}
