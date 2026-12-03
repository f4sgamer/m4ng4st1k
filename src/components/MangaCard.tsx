import Link from "next/link";
import type { VolumeCard } from "@/db/queries";
import { formatPrice, volumeName } from "@/lib/text";
import { Cover } from "./Cover";

export function MangaCard({
  v,
  note,
  eager,
  showShip,
  forceNew,
  large,
}: {
  v: VolumeCard;
  eager?: boolean;
  note?: number;
  showShip?: boolean;
  forceNew?: boolean;
  large?: boolean;
}) {
  const realDrop = Math.max(v.realDropPct ?? 0, note ?? 0);
  const badge = v.isPreorder
    ? { text: "Ön Sipariş", cls: "bg-amber-400/95 text-stone-950" }
    : (forceNew || v.isNew)
      ? { text: "Yeni", cls: "bg-[#b45309] text-white" }
      : realDrop >= 5
        ? { text: `Gerçek İndirim -%${realDrop}`, cls: "bg-[#15803d] text-white" }
        : v.restocked
          ? { text: "Stoka döndü", cls: "bg-[#1d4ed8] text-white" }
          : v.oop
            ? { text: "Baskısı tükenmiş", cls: "bg-[#1c1917]/90 text-[#f4efe8]" }
            : null;

  const secondaryNew = (forceNew || v.isNew) && realDrop >= 5;

  return (
    <Link
      href={`/manga/${v.slug}`}
      prefetch={false}
      className={`glass-card group relative flex h-full flex-col ${large ? "p-3" : "p-2.5"}`}
    >
      <div className="relative overflow-hidden rounded-xl">
        <Cover
          title={v.seriesTitle}
          number={v.number}
          url={v.coverUrl}
          eager={eager}
          out={v.price === null}
          borrowed={v.borrowed}
          sizes={large ? "(max-width: 640px) 172px, 240px" : "(max-width: 640px) 46vw, 210px"}
        />
        {badge && (
          <span className={`absolute top-2 left-2 z-10 rounded-full px-2.5 py-0.5 text-[11px] font-bold shadow-sm backdrop-blur-xs ${badge.cls}`}>
            {badge.text}
          </span>
        )}
        {secondaryNew && (
          <span className="absolute bottom-2 left-2 z-10 rounded-full bg-[#15803d]/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
            Gerçek İndirim -%{realDrop}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col px-1 pt-2.5">
        <h3 className={`line-clamp-2 leading-snug font-semibold group-hover:text-accent2 ${large ? "text-[0.98rem] sm:text-base" : "text-[0.92rem]"}`}>
          {volumeName(v.seriesTitle, v.number, v.label)}
        </h3>
        <p className="mt-0.5 truncate text-xs text-muted">{v.publisher}</p>
        <div className="mt-auto pt-2.5">
          {v.price === null ? (
            <p className="text-sm font-semibold text-muted">
              {v.isPreorder ? "Ön sipariş bekleniyor" : v.oop ? "Baskısı tükenmiş" : "Stokta yok"}
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline gap-1.5">
                <p className={`font-mono font-bold tracking-tight text-price ${large ? "text-xl" : "text-lg"}`}>
                  {formatPrice(v.price)}
                </p>
                {realDrop >= 5 && v.prevPrice && v.prevPrice > v.price && (
                  <s className="font-mono text-xs text-muted">{formatPrice(v.prevPrice)}</s>
                )}
              </div>
              {showShip && v.shipTotal !== null && (
                <p className="text-xs text-muted">Kargo dahil {formatPrice(v.shipTotal)}</p>
              )}
              <p className="truncate text-xs text-muted">
                {v.store}{v.storeCount > 1 && ` · ${v.storeCount} mağaza`}
              </p>
            </>
          )}
        </div>
      </div>
    </Link>
  );
}

