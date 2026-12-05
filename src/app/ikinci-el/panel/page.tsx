import type { Metadata } from "next";
import Link from "next/link";
import { AccountTabs } from "@/components/AccountTabs";
import { MarketDashboard } from "@/components/MarketDashboard";
import { PageBand, PageHero } from "@/components/PageBand";
import { requireUser } from "@/lib/auth";
import { userMarketDashboard } from "@/lib/market";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "İkinci El Panelim", robots: { index: false } };

export default async function MarketPanelPage() {
  const user = await requireUser("/ikinci-el/panel");
  const data = await userMarketDashboard(user.id);

  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[
          { label: "Ana sayfa", href: "/" },
          { label: "İkinci El Pazarı", href: "/ikinci-el" },
          { label: "Panelim" },
        ]}
        title="İkinci El Panelim"
        subtitle="Yayınladığın ilanlar, gelen/giden tekliflerin ve güvenli siparişlerinin tamamı tek ekranda."
        actions={
          <Link href="/ikinci-el" className="glass-btn text-xs">
            ‹ Pazara dön
          </Link>
        }
      >
        <AccountTabs at="/ikinci-el/panel" />
      </PageHero>

      <PageBand tone="wh">
        <MarketDashboard data={data} />
      </PageBand>
    </>
  );
}
