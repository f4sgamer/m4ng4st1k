import type { Metadata } from "next";
import { BulkListingForm } from "@/components/market/BulkListingForm";
import { MarketNav } from "@/components/market/MarketNav";
import { PageBand, PageHero } from "@/components/PageBand";
import { requireUser } from "@/lib/auth";
import { sellerLimits } from "@/lib/market";
import { shelfVolumesForBulk } from "@/lib/market-insights";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Kitaplıktan Toplu İlan", robots: { index: false } };

export default async function BulkPage() {
  const user = await requireUser("/ikinci-el/toplu");
  const [vols, limits] = await Promise.all([shelfVolumesForBulk(user.id), sellerLimits(user.id)]);
  const max = Math.max(0, Math.min(limits.isPro ? 50 : 10, limits.maxActive - limits.active));
  return (
    <>
      <PageHero tone="yl" crumbs={[{ label: "İkinci El Pazarı", href: "/ikinci-el" }, { label: "Toplu ilan" }]} title="Kitaplığından toplu ilan" subtitle={`Okuyup bitirdiğin ciltleri tek seferde satışa çıkar. Aktif ilan: ${limits.active}/${limits.maxActive}.`}>
        <MarketNav userId={user.id} at="/ikinci-el/toplu" />
      </PageHero>
      <PageBand tone="wh">
        {max === 0 ? <p className="mag-panel p-6 text-sm">Aktif ilan sınırına ulaştın. Pro Dükkan ile sınırsız ilan açabilirsin.</p> : <BulkListingForm volumes={vols} max={max} isPro={limits.isPro} />}
      </PageBand>
    </>
  );
}
