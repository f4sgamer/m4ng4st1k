import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { cachedDiscoverCatalog } from "@/db/cached";
import { lastCatalogSyncAt, realDrops, userLibrarySummary } from "@/db/queries";
import { AdBanner } from "@/components/AdBanner";
import { DiscoverExplorer } from "@/components/DiscoverExplorer";
import { MangaCard } from "@/components/MangaCard";
import { PageBand } from "@/components/PageBand";
import { getAdSettings } from "@/lib/ads";
import { getPublicAiStatus } from "@/lib/ai-config";
import { currentUser } from "@/lib/auth";
import { buildRails, genreTiles, spotlightPool, toDiscoverSeries } from "@/lib/discover";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMeta({
  title: "Manga Önerileri: Tamamlanmış Seriler, Bütçeye Göre Mangalar, İndirimler",
  description:
    "Hangi mangayı okumalı? Türkiye'de tamamlanmış manga serileri, devam eden seriler, bütçe aralığına göre manga önerileri ve gerçek indirimdeki ciltler.",
  ogTitle: "Manga Keşfet: Sana Göre Seriler",
  path: "/kesfet",
  keywords: ["manga önerileri", "hangi manga okunur", "tamamlanmış mangalar", "başlangıç için manga"],
});

const syncLabelOf = (iso: string | null) => {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" }).format(d);
};

export default async function DiscoverPage() {
  const [all, drops, lastSync, ads, aiStatus, user] = await Promise.all([cachedDiscoverCatalog(), realDrops(12), lastCatalogSyncAt(), getAdSettings(), getPublicAiStatus(), currentUser()]);
  const lib = user && aiStatus.ready ? await userLibrarySummary(user.id) : null;
  const catalog = all.map(toDiscoverSeries);

  return (
    <>
      <DiscoverExplorer
        catalog={catalog}
        spotlight={spotlightPool(all)}
        tiles={genreTiles(catalog, 12)}
        rails={buildRails(catalog)}
        syncLabel={syncLabelOf(lastSync)}
        aiStatus={aiStatus}
        libraryCount={lib ? new Set([...lib.ownedTitles, ...lib.favoriteTitles]).size : 0}
        isAdmin={user?.role === "admin"}
      />

      {/* Ana sayfadaki pembe kâğıt indirim bölümüyle birebir uyumlu şerit */}
      {drops.length > 0 && (
        <section className="mag-sec mag-pk border-t border-[var(--glass-border)]" aria-labelledby="kesfet-indirimler">
          <div className="mag-in">
            <div className="mag-hd">
              <div>
                <h2 id="kesfet-indirimler">Gerçek indirimdeki ciltler</h2>
                <p className="mag-sm mt-1">
                  Fiyat geçmişi takibimize göre son dönemde gerçekten fiyatı düşen manga ciltleri.
                </p>
              </div>
              <Link href="/ara?dip=1">Tümünü gör</Link>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
              {drops.map((v) => (
                <MangaCard key={v.id} v={v} />
              ))}
            </div>
          </div>
        </section>
      )}

      {ads.enabled && ads.adsenseClient && ads.slotCatalog && (
        <PageBand tone="wh" className="!py-6">
          <AdBanner client={ads.adsenseClient} slot={ads.slotCatalog} />
        </PageBand>
      )}
    </>
  );
}
