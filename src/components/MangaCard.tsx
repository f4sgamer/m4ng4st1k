import Link from "next/link";
import type { VolumeCard } from "@/db/queries";
import { formatPrice, volumeName } from "@/lib/text";
import { Cover } from "./Cover";

export function MangaCard({ v, note, eager }: { v: VolumeCard; eager?: boolean; note?: number }) {
  return (
    <Link href={`/manga/${v.slug}`} prefetch={false} className="group relative flex flex-col">
      <div className="overflow-hidden border border-line"><Cover title={v.seriesTitle} number={v.number} url={v.coverUrl} eager={eager} out={v.price === null} borrowed={v.borrowed} /></div>
      <div className="flex flex-1 flex-col pt-2.5">
        <h3 className="leading-snug font-semibold group-hover:underline">{volumeName(v.seriesTitle, v.number, v.label)}</h3>
        <p className="text-sm text-muted">{v.publisher}</p>
        <div className="mt-auto pt-2">
          {v.price === null ? <p className="font-semibold text-muted">Stokta yok</p> : (
            <>
              <p className="font-display text-2xl font-bold text-price">{formatPrice(v.price)}</p>
              {note ? <p className="text-sm text-muted">Etiketten %{note} ucuz</p> : null}
              <p className="text-sm text-muted">{v.store}{v.storeCount > 1 && `, ${v.storeCount} mağazada`}</p>
            </>
          )}
        </div>
      </div>
    </Link>
  );
}
