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
      className={`mag-panel ${compact ? "p-4 sm:p-5" : "p-4 sm:p-5"} ${
        outOfStock ? "border-[var(--mag-cover-bg)]" : ""
      }`}
    >
      <div>
        <h2 className="font-display text-base sm:text-lg">
          {outOfStock ? "Diğer mağazalarda stok kontrol et" : "Diğer mağazalarda da gör"}
        </h2>
        <p className="mt-0.5 text-xs text-muted">
          {outOfStock
            ? `${subject} diğer satıcılarda stokta bulunabilir.`
            : `${subject} için güncel fiyat, hızlı teslimat ve satıcı tekliflerine göz at.`}
        </p>
      </div>

      <ul className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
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
                <div className="flex items-center justify-between gap-2">
                  <StoreLogo slug={item.slug} name={item.name} size="md" variant="full" />
                  <span
                    aria-hidden
                    className={`shrink-0 border-2 px-2.5 py-1 text-[11px] font-extrabold ${
                      isAmazon
                        ? "border-[var(--c-drop)] bg-[var(--c-drop)] text-white dark:text-[#0b1f12]"
                        : "border-[var(--mag-border)] bg-bg text-accent2"
                    }`}
                  >
                    {item.directProduct ? "Ürüne git ↗" : "Gör ↗"}
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-extrabold text-ink">{item.name}</p>
                    {isAmazon && <span className="mag-badge mag-badge-ok">★ Avantajlı Fiyat</span>}
                  </div>
                  <p className="truncate text-[11px] font-semibold text-muted">
                    {isAmazon ? "Prime ile hızlı teslimat" : item.badge}
                  </p>
                </div>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
