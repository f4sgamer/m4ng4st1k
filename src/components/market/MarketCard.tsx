import Link from "next/link";
import { Cover } from "@/components/Cover";
import type { MarketListingCard } from "@/lib/market";
import { CONDITIONS, DELIVERY_MODES, type DeliveryMode } from "@/lib/market-shared";
import { formatPrice } from "@/lib/text";

/** İkinci el ilan kartı: öne çıkarma, nadir, fiyatı düştü, Pro ve takas rozetleriyle. */
export function MarketCard({ item, headingLevel = "h2" }: { item: MarketListingCard; headingLevel?: "h2" | "h3" }) {
  const savingsPct = item.retailPrice && item.retailPrice > item.price ? Math.round(((item.retailPrice - item.price) / item.retailPrice) * 100) : 0;
  const photo = item.photos[0] ?? null;
  const H = headingLevel;
  const promoted = item.highlighted || item.promotedTop || item.showcase || item.seriesTop;
  return (
    <Link
      href={`/ikinci-el/${item.slug}`}
      prefetch={false}
      className={`glass-card group flex h-full flex-col overflow-hidden ${item.highlighted ? "outline-[3px] outline-offset-[-3px] outline-[var(--mag-yellow,#ffd23f)]" : ""}`}
    >
      <div className="relative aspect-[4/3] overflow-hidden border-b-[2.5px] border-[var(--mag-border)] bg-bg">
        {photo ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={photo} alt={item.title} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
        ) : (
          <div className="grid h-full w-full place-items-center p-3">
            <div className="mag-cv w-24 !border-2">
              <Cover title={item.seriesTitle ?? item.title} url={item.fallbackCover} fillContainer sizes="110px" small />
            </div>
          </div>
        )}
        <span className="mag-badge mag-badge-ink absolute top-0 left-0 border-0">{CONDITIONS[item.condition]?.short ?? item.condition}</span>
        {savingsPct >= 10 && <span className="mag-badge mag-badge-drop absolute top-0 right-0 border-0 font-display">-%{savingsPct}</span>}
        <div className="absolute bottom-0 left-0 flex flex-wrap gap-0">
          {item.isSet && <span className="mag-badge mag-badge-preorder border-0">{item.volumeCount} Cilt Set</span>}
          {item.rare && <span className="mag-badge mag-badge-new border-0">Baskısı tükendi</span>}
          {item.swapOk && <span className="mag-badge mag-badge-info border-0">Takas olur</span>}
        </div>
        {promoted && <span className="mag-badge mag-badge-yl absolute right-0 bottom-0 border-0">★ Öne Çıkan</span>}
      </div>
      <div className="flex flex-1 flex-col p-3.5">
        <H className="line-clamp-2 text-sm leading-snug font-extrabold group-hover:underline">{item.title}</H>
        <p className="mt-1 truncate text-xs font-medium text-muted">
          {item.city}{item.district ? ` / ${item.district}` : ""} · {DELIVERY_MODES[item.deliveryMode as DeliveryMode]?.short}
          {item.shippingPayer === "satici" && item.deliveryMode !== "elden" ? " · Ücretsiz kargo" : ""}
        </p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <div>
            <p className="mag-price text-xl text-price">{formatPrice(item.price)}</p>
            {item.previousPrice && item.previousPrice > item.price ? (
              <p className="text-[11px] font-bold text-drop">Fiyatı düştü: <s className="font-medium text-muted">{formatPrice(item.previousPrice)}</s></p>
            ) : item.retailPrice && item.retailPrice > item.price ? (
              <p className="text-[11px] font-medium text-muted">Sıfırı: <s>{formatPrice(item.retailPrice)}</s></p>
            ) : null}
          </div>
          <span className="truncate text-right text-[11px] font-semibold text-muted">
            {item.sellerPro && <span className="mag-badge mag-badge-ink mr-1 px-1 py-0 text-[9px]">PRO</span>}
            {item.sellerName}
            {item.sellerRating ? ` · ★${item.sellerRating}` : ""}
          </span>
        </div>
      </div>
    </Link>
  );
}

export function MarketGrid({ items, headingLevel }: { items: MarketListingCard[]; headingLevel?: "h2" | "h3" }) {
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => (
        <li key={item.id}>
          <MarketCard item={item} headingLevel={headingLevel} />
        </li>
      ))}
    </ul>
  );
}
