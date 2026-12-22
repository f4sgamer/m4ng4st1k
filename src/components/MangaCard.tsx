import Link from "next/link";
import type { VolumeCard } from "@/db/queries";
import { bestDiscount } from "@/lib/discount";
import { formatPrice, volumeName } from "@/lib/text";
import { Cover } from "./Cover";
import { StoreLogo } from "./StoreLogo";

export function MangaCard({
  v,
  listDiscount,
  eager,
  showShip,
  forceNew,
  large,
}: {
  v: VolumeCard;
  eager?: boolean;
  /** Liste fiyatına göre indirim de sayılsın (indirim listeleri); aksi halde yalnızca fiyat geçmişi. */
  listDiscount?: boolean;
  showShip?: boolean;
  forceNew?: boolean;
  large?: boolean;
}) {
  const discount = bestDiscount(v, { list: Boolean(listDiscount) });
  // Kapakta tek etiket: indirim > ön sipariş > yeni > stoka döndü. Stok durumunu kapak ve fiyat satırı zaten söylüyor.
  const badge = discount
    ? { text: `%${discount.pct}`, cls: "mag-badge-drop font-display" }
    : v.isPreorder
      ? { text: "Ön sipariş", cls: "mag-badge-preorder" }
      : forceNew || v.isNew
        ? { text: "Yeni", cls: "mag-badge-new" }
        : v.restocked
          ? { text: "Stoka döndü", cls: "mag-badge-info" }
          : null;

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
          hideOut
          borrowed={v.borrowed}
          sizes={large ? "(max-width: 640px) 172px, 240px" : "(max-width: 640px) 46vw, 210px"}
        />
        {badge && (
          <span className={`mag-badge absolute top-0 right-0 z-10 ${badge.cls}`}>{badge.text}</span>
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
              {discount && <s className="mag-sm text-xs">{formatPrice(discount.from)}</s>}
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
