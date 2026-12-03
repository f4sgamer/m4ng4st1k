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
    ? { text: "Ön Sipariş", cls: "bg-[#ffd400] text-[#15152b]" }
    : (forceNew || v.isNew)
      ? { text: "Yeni", cls: "bg-[#e1002d] text-white" }
      : realDrop >= 5
        ? { text: `-%${realDrop}`, cls: "bg-[#5c0a22] text-white dark:bg-[#e1002d]" }
        : v.restocked
          ? { text: "Stoka döndü", cls: "bg-[#0e2350] text-white dark:bg-[#60a5fa] dark:text-[#0e2350]" }
          : v.oop
            ? { text: "Baskı tükendi", cls: "bg-[#15152b] text-white" }
            : null;

  const secondaryNew = (forceNew || v.isNew) && realDrop >= 5;

  return (
    <Link
      href={`/manga/${v.slug}`}
      prefetch={false}
      className={`glass-card group relative flex h-full flex-col ${large ? "p-3" : "p-2.5"}`}
    >
      <div className="relative overflow-hidden border-[2.5px] border-[var(--mag-border)] bg-card">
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
          <span className={`absolute top-0 right-0 z-10 px-2.5 py-1 font-display text-xs leading-none tracking-tight ${badge.cls}`}>
            {badge.text}
          </span>
        )}
        {secondaryNew && (
          <span className="absolute bottom-0 left-0 z-10 bg-[#15152b] px-2 py-0.5 text-[11px] font-extrabold text-[#ffd400]">
            -%{realDrop}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col pt-2.5">
        <h3 className={`line-clamp-2 leading-snug font-extrabold group-hover:underline ${large ? "text-[0.98rem] sm:text-base" : "text-[0.92rem]"}`}>
          {volumeName(v.seriesTitle, v.number, v.label)}
        </h3>
        <p className="mt-0.5 truncate text-xs font-medium text-muted">{v.publisher}</p>
        <div className="mt-auto pt-2.5">
          {v.price === null ? (
            <p className="text-sm font-bold text-muted">
              {v.isPreorder ? "Ön sipariş bekleniyor" : v.oop ? "Baskısı tükenmiş" : "Stokta yok"}
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline gap-1.5">
                <p className={`font-display leading-none tracking-tight text-price ${large ? "text-[1.45rem]" : "text-[1.28rem]"}`}>
                  {formatPrice(v.price)}
                </p>
                {realDrop >= 5 && v.prevPrice && v.prevPrice > v.price && (
                  <s className="text-xs font-semibold text-muted">{formatPrice(v.prevPrice)}</s>
                )}
              </div>
              {showShip && v.shipTotal !== null && (
                <p className="mt-0.5 text-xs text-muted">Kargo dahil {formatPrice(v.shipTotal)}</p>
              )}
              <p className="mt-0.5 truncate text-xs text-muted">
                {v.store}{v.storeCount > 1 && ` · ${v.storeCount} mağaza`}
              </p>
            </>
          )}
        </div>
      </div>
    </Link>
  );
}
