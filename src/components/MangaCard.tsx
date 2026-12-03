import Link from "next/link";
import type { VolumeCard } from "@/db/queries";
import { formatPrice, volumeName } from "@/lib/text";
import { Cover } from "./Cover";

export function MangaCard({ v, note, eager, showShip }: { v: VolumeCard; eager?: boolean; note?: number; showShip?: boolean }) {
  const badge = v.isAllTimeLow ? { text: "Tarihi dip", cls: "bg-[#00702f] text-white" }
    : v.isLow90d ? { text: "90 gün dibi", cls: "bg-[#00702f] text-white" }
    : v.restocked ? { text: "Stoka döndü", cls: "bg-[#1463c8] text-white" }
    : v.oop ? { text: "Baskısı tükenmiş olabilir", cls: "bg-[#111] text-[#ffdc00]" }
    : null;
  return (
    <Link href={`/manga/${v.slug}`} prefetch={false} className="group relative flex flex-col">
      <div className="relative overflow-hidden border border-line">
        <Cover title={v.seriesTitle} number={v.number} url={v.coverUrl} eager={eager} out={v.price === null} borrowed={v.borrowed} />
        {badge && <span className={`absolute top-0 left-0 z-10 px-2 py-0.5 text-xs font-bold ${badge.cls}`}>{badge.text}</span>}
      </div>
      <div className="flex flex-1 flex-col pt-2.5">
        <h3 className="leading-snug font-semibold group-hover:underline">{volumeName(v.seriesTitle, v.number, v.label)}</h3>
        <p className="text-sm text-muted">{v.publisher}</p>
        <div className="mt-auto pt-2">
          {v.price === null ? <p className="font-semibold text-muted">{v.oop ? "Baskısı tükenmiş olabilir" : "Stokta yok"}</p> : (
            <>
              <p className="font-display text-2xl font-bold text-price">{formatPrice(v.price)}</p>
              {showShip && v.shipTotal !== null && <p className="text-xs text-muted">Kargo dahil {formatPrice(v.shipTotal)}</p>}
              {note ? <p className="text-sm text-muted">Etiketten %{note} ucuz</p> : null}
              <p className="text-sm text-muted">{v.store}{v.storeCount > 1 && `, ${v.storeCount} mağazada`}</p>
            </>
          )}
        </div>
      </div>
    </Link>
  );
}
