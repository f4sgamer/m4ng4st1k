"use client";
import type { MarketplaceLink } from "@/lib/affiliate";
import { StoreLogo } from "./StoreLogo";

export function trackDirectClick(item: MarketplaceLink) {
  if (!item.directLink) return;
  const payload = JSON.stringify({
    slug: item.slug,
    volumeId: item.volumeId,
    seriesId: item.seriesId,
    source: item.source,
  });
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      navigator.sendBeacon("/api/ortak-tik", blob);
      return;
    }
    void fetch("/api/ortak-tik", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    });
  } catch {
    // Tıklama kaydı yönlendirmeyi asla engellememeli.
  }
}

/**
 * Amazon.com.tr, Trendyol ve Hepsiburada mağaza kartları.
 * - Amazon bağlantıları maskelenmeden doğrudan hedefe gider; tıklama beacon ile sayılır.
 */
export function MarketplaceLinks({
  links,
  subject,
  outOfStock = false,
  compact = false,
}: {
  links: MarketplaceLink[];
  subject: string;
  outOfStock?: boolean;
  compact?: boolean;
}) {
  if (!links.length) return null;

  const ordered = [...links].sort((a, b) => Number(b.slug === "amazon-tr") - Number(a.slug === "amazon-tr"));

  return (
    <section
      aria-label="Diğer mağazalarda gör"
      className={compact ? "" : "border-t border-line pt-5"}
    >
      <div>
        <h2 className="text-base font-extrabold sm:text-lg">
          {outOfStock ? "Diğer mağazalarda stok kontrol et" : "Diğer mağazalarda da gör"}
        </h2>
        <p className="mt-0.5 text-xs text-muted">
          {outOfStock
            ? `${subject} diğer satıcılarda stokta bulunabilir.`
            : `${subject} için güncel fiyat, hızlı teslimat ve satıcı tekliflerine göz at.`}
        </p>
      </div>

      <ul className="mt-3.5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,15.5rem),1fr))] gap-2.5">
        {ordered.map((item) => {
          const isAmazon = item.slug === "amazon-tr";
          return (
            <li key={item.slug}>
              <a
                href={item.href}
                target="_blank"
                rel="sponsored nofollow noopener"
                onClick={() => trackDirectClick(item)}
                aria-label={
                  item.directProduct
                    ? `${item.name} üzerinde ${subject} avantajlı fiyatına git`
                    : `${item.name} üzerinde ${subject} avantajlı fiyatını gör`
                }
                className={`glass-card flex h-full flex-col justify-between gap-2.5 p-3.5 ${
                  isAmazon ? "store-best-glow" : ""
                }`}
              >
                <div className="flex items-center gap-3">
                  <StoreLogo slug={item.slug} name={item.name} size="md" variant="full" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-ink">{item.name}</p>
                    <p className="truncate text-xs font-semibold text-muted">{isAmazon ? "Prime ile hızlı teslimat" : item.badge}</p>
                  </div>
                </div>
                <span aria-hidden className="store-go">
                  <span className="truncate">{item.name} {item.directProduct ? "fiyatına git" : "fiyatını gör"}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
