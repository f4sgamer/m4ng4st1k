import type { Metadata } from "next";
import Link from "next/link";
import { curatedShelves } from "@/db/queries";
import { AdBanner } from "@/components/AdBanner";
import { DiscoverExplorer } from "@/components/DiscoverExplorer";
import { MangaCard } from "@/components/MangaCard";
import { getAdSettings } from "@/lib/ads";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Keşfet: Tamamlanmış ve devam eden manga serileri, fiyat aralığına göre öneriler",
  description: "Türkiye'de tamamlanmış manga serileri, devam eden seriler, bütçe aralığına göre manga önerileri ve gerçek indirimdeki ciltler.",
  alternates: { canonical: "/kesfet" },
};

export default async function DiscoverPage() {
  const [{ all, drops, lastSync }, ads] = await Promise.all([curatedShelves(), getAdSettings()]);

  return (
    <div className="space-y-12">
      <DiscoverExplorer catalog={all} lastSync={lastSync} />

      {drops.length > 0 && (
        <section>
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <div>
              <h2 className="page-title">Gerçek indirimdeki ciltler</h2>
              <p className="mt-0.5 text-xs text-muted sm:text-sm">
                Fiyat geçmişi takibimize göre son dönemde gerçekten fiyatı düşen manga ciltleri.
              </p>
            </div>
            <Link href="/ara?dip=1" className="shrink-0 text-xs font-semibold text-accent2 hover:underline sm:text-sm">
              Tümünü gör →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
            {drops.map((v, i) => <MangaCard key={v.id} v={v} eager={i < 6} />)}
          </div>
        </section>
      )}

      {ads.enabled && ads.adsenseClient && ads.slotCatalog && (
        <AdBanner client={ads.adsenseClient} slot={ads.slotCatalog} />
      )}
    </div>
  );
}
