import type { Metadata } from "next";
import Link from "next/link";
import { AccountTabs } from "@/components/AccountTabs";
import { MarketDashboard } from "@/components/MarketDashboard";
import { requireUser } from "@/lib/auth";
import { userMarketDashboard } from "@/lib/market";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "İkinci El Panelim", robots: { index: false } };

export default async function MarketPanelPage() {
  const user = await requireUser("/ikinci-el/panel");
  const data = await userMarketDashboard(user.id);

  return (
    <div className="space-y-6">
      <AccountTabs at="/ikinci-el/panel" />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">İkinci El Panelim</h1>
          <p className="mt-1 text-sm text-muted">
            Yayınladığın ilanlar, gelen/giden tekliflerin ve güvenli siparişlerinin tamamı tek ekranda.
          </p>
        </div>
        <Link href="/ikinci-el" className="glass-pill px-4 py-1.5 text-xs font-semibold">
          ‹ Pazara dön
        </Link>
      </div>
      <MarketDashboard data={data} />
    </div>
  );
}
