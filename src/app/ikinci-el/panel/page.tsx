import type { Metadata } from "next";
import Link from "next/link";
import { AccountTabs } from "@/components/AccountTabs";
import { MarketDashboard, type DashTab } from "@/components/market/MarketDashboard";
import { MarketNav } from "@/components/market/MarketNav";
import { PageBand, PageHero } from "@/components/PageBand";
import { requireUser } from "@/lib/auth";
import { sellerListings, sellerLimits } from "@/lib/market";
import { listNotifications } from "@/lib/market-notify";
import { userMarketDashboard } from "@/lib/market-orders";
import { formatPrice } from "@/lib/text";
import { walletBalance } from "@/lib/market-revenue";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "İkinci El Panelim", robots: { index: false } };

const TABS: DashTab[] = ["ilanlar", "teklifler", "satislar", "alislar", "bildirimler"];

export default async function MarketPanelPage({ searchParams }: { searchParams: Promise<{ sekme?: string }> }) {
  const user = await requireUser("/ikinci-el/panel");
  const sp = await searchParams;
  const tab = (TABS as string[]).includes(sp.sekme ?? "") ? (sp.sekme as DashTab) : "ilanlar";
  const [listings, data, notes, limits, balance] = await Promise.all([
    sellerListings(user.id),
    userMarketDashboard(user.id),
    listNotifications(user.id),
    sellerLimits(user.id),
    walletBalance(user.id),
  ]);

  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "İkinci El Pazarı", href: "/ikinci-el" }, { label: "Panelim" }]}
        title="İkinci El Panelim"
        subtitle={`İlanların, teklifler, siparişler ve bildirimler tek ekranda. Aktif ilan: ${limits.active}/${limits.maxActive}${limits.isPro ? " · Pro Dükkan" : ""} · Bakiye: ${formatPrice(balance)}`}
        actions={<Link href="/ikinci-el" className="glass-btn text-xs">‹ Pazara dön</Link>}
      >
        <AccountTabs at="/ikinci-el/panel" />
        <MarketNav userId={user.id} at="/ikinci-el/panel" />
      </PageHero>
      <PageBand tone="wh">
        <MarketDashboard tab={tab} listings={listings} data={data} notes={notes} isPro={limits.isPro} />
      </PageBand>
    </>
  );
}
