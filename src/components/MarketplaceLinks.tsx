"use client";
import type { MarketplaceLink } from "@/lib/affiliate";
import { StoreLogo } from "./StoreLogo";

function trackDirectClick(item: MarketplaceLink) {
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
 * Amazon.com.tr, Trendyol ve Hepsiburada satış ortaklığı kartları.
 * - Amazon bağlantıları maskelenmeden doğrudan hedefe gider (program kurallarına tam uyumlu).
 * - Güncel fiyat/stok mağazada açılır; kazınmış/bayat fiyat gösterilmez.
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

  return (
    <section
      aria-label="Pazaryerlerinde kontrol et"
      className={`glass ${compact ? "p-4 sm:p-5" : "p-4 sm:p-5"} ${
        outOfStock ? "border-amber-500/70" : ""
      }`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-semibold sm:text-lg">
            {outOfStock
              ? "Pazaryerlerinde stok kontrol et"
              : "Pazaryerlerinde de kontrol et"}
          </h2>
          <p className="mt-0.5 text-[11px] text-muted sm:text-xs">
            {outOfStock
              ? `${subject} takip edilen kitapçılarda stoksuz görünüyor; pazaryeri satıcılarında bulunabilir.`
              : `${subject} için güncel fiyat, Prime/hızlı teslimat ve satıcı tekliflerini kontrol et.`}
          </p>
        </div>
        <span className="rounded-full border border-line px-2 py-0.5 text-[10px] font-semibold text-muted">
          İş ortağı
        </span>
      </div>

      <ul className="mt-3 grid gap-2.5 sm:grid-cols-3">
        {links.map((item) => (
          <li key={item.slug}>
            <a
              href={item.href}
              target="_blank"
              rel="sponsored nofollow noopener"
              onClick={() => trackDirectClick(item)}
              aria-label={`${item.name} üzerinde ${subject} ara ve güncel fiyatı gör`}
              className="glass-card flex h-full items-center justify-between gap-2.5 p-3 transition-transform"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <StoreLogo slug={item.slug} name={item.name} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{item.name}</p>
                  <p className="truncate text-[11px] text-muted">{item.badge}</p>
                </div>
              </div>
              <span
                aria-hidden
                className="shrink-0 rounded-full border border-line bg-bg/60 px-2.5 py-1 text-[11px] font-semibold text-accent2"
              >
                Gör ↗
              </span>
            </a>
          </li>
        ))}
      </ul>

      <p className="mt-2.5 text-[11px] text-muted">
        Bağlantılar satış ortaklığı içerebilir; ödediğin fiyatı değiştirmez. Güncel fiyat ve stok bilgisi ilgili pazaryerinde gösterilir.
      </p>
    </section>
  );
}
