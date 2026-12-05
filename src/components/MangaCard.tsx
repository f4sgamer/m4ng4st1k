import Link from "next/link";
import type { VolumeCard } from "@/db/queries";
import { formatPrice, volumeName } from "@/lib/text";
import { Cover } from "./Cover";
import { StoreLogo } from "./StoreLogo";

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
    ? { text: "Ön Sipariş", cls: "mag-badge-preorder" }
    : (forceNew || v.isNew)
      ? { text: "Yeni", cls: "mag-badge-new" }
      : realDrop >= 5
        ? { text: `-%${realDrop}`, cls: "mag-badge-drop font-display" }
        : v.restocked
          ? { text: "Stoka döndü", cls: "mag-badge-info" }
          : v.oop
            ? { text: "Baskı tükendi", cls: "mag-badge-ink" }
            : null;

  const secondaryNew = (forceNew || v.isNew) && realDrop >= 5;

  return (
    <Link
      href={`/manga/${v.slug}`}
      prefetch={false}
      className="mag-it group h-full"
    >
      <div className="mag-cv">
        <Cover
          title={v.seriesTitle}
          number={v.number}
          url={v.coverUrl}
          eager={eager}
          fillContainer
          out={v.price === null}
          borrowed={v.borrowed}
          sizes={large ? "(max-width: 640px) 172px, 240px" : "(max-width: 640px) 46vw, 210px"}
        />
        {badge && (
          <span className={`mag-badge absolute top-0 right-0 z-10 border-0 ${badge.cls}`}>
            {badge.text}
          </span>
        )}
        {secondaryNew && (
          <span className="mag-badge mag-badge-preorder absolute bottom-0 left-0 z-10 border-0 font-display">
            -%{realDrop}
          </span>
        )}
      </div>

      <h3 className={`line-clamp-2 ${large ? "text-base" : ""}`}>
        {volumeName(v.seriesTitle, v.number, v.label)}
      </h3>
      <span className="mag-sm truncate">{v.publisher}</span>

      <div className="mt-auto pt-2">
        {v.price === null ? (
          <span className="mag-sm font-bold">
            {v.isPreorder ? "Ön sipariş bekleniyor" : v.oop ? "Baskısı tükenmiş" : "Stokta yok"}
          </span>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline gap-1.5">
              <span className={`mag-price ${large ? "text-2xl" : "text-[1.35rem]"}`}>
                {formatPrice(v.price)}
              </span>
              {realDrop >= 5 && v.prevPrice && v.prevPrice > v.price && (
                <s className="mag-sm text-xs">{formatPrice(v.prevPrice)}</s>
              )}
            </div>
            {showShip && v.shipTotal !== null && (
              <span className="mag-sm block text-xs">Kargo dahil {formatPrice(v.shipTotal)}</span>
            )}
            {v.store && (
              <span className="mag-sm mt-0.5 flex items-center gap-1.5 text-xs">
                <StoreLogo slug={v.storeSlug} name={v.store} size="xs" />
                <span className="truncate">
                  {v.store}{v.storeCount > 1 && ` · ${v.storeCount} mağaza`}
                </span>
              </span>
            )}
          </>
        )}
      </div>
    </Link>
  );
}
