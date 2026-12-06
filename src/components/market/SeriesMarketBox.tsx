import Link from "next/link";
import { PageBand } from "@/components/PageBand";
import type { MarketListingCard } from "@/lib/market";
import { usedPriceStats } from "@/lib/market-insights";
import { formatPrice } from "@/lib/text";
import { MarketGrid } from "./MarketCard";

/** Seri ve cilt sayfalarındaki ikinci el kutusu: Seri Vitrini paketliler önce, fiyat geçmişi ve satış çağrısı. */
export async function SeriesMarketBox({ series, items, volumeId, volumeName }: {
  series: { id: number; slug: string; title: string };
  items: MarketListingCard[];
  volumeId?: number;
  volumeName?: string;
}) {
  const st = await usedPriceStats(volumeId ? { volumeId } : { seriesId: series.id });
  return (
    <PageBand tone="yl" ariaLabel={`${series.title} ikinci el pazarı`}>
      <div className="mag-hd">
        <div>
          <h2>{volumeName ?? series.title} ikinci el</h2>
          <p className="mag-sm mt-1">
            {st.sold > 0 && st.avg
              ? `Son 6 ayda ${st.sold} satış · ${volumeId ? "" : "cilt başına "}ortalama ${formatPrice(st.avg)} (en düşük ${formatPrice(st.min ?? st.avg)}, en yüksek ${formatPrice(st.max ?? st.avg)})`
              : "Üyelerimizden güvenli ödemeli ikinci el ciltler ve setler"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/ikinci-el/sat?seri=${series.slug}`} className="btn-primary !border-none text-xs">Elinde varsa sat →</Link>
          <Link href={`/ikinci-el/seri/${series.slug}`} className="glass-btn text-xs">Tüm ikinci eller · eksiklerini tamamla</Link>
        </div>
      </div>
      {items.length > 0 ? <MarketGrid items={items.slice(0, 4)} headingLevel="h3" /> : <p className="mag-sm font-semibold">Bu seride henüz ikinci el ilan yok. Seri sayfasından alarm kurabilirsin.</p>}
    </PageBand>
  );
}
