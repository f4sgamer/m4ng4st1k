import type { Metadata } from "next";
import Link from "next/link";
import { MarketNav } from "@/components/market/MarketNav";
import { SellerSettingsForm } from "@/components/market/SellerSettingsForm";
import { PageBand, PageHero } from "@/components/PageBand";
import { requireUser } from "@/lib/auth";
import { sellerSettings } from "@/lib/market-revenue";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Satıcı Ayarları", robots: { index: false } };

export default async function SellerSettingsPage() {
  const user = await requireUser("/ikinci-el/ayarlar");
  const s = await sellerSettings(user.id);
  const key = user.handle ?? user.id;
  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[{ label: "İkinci El Pazarı", href: "/ikinci-el" }, { label: "Satıcı ayarları" }]}
        title="Satıcı ayarları"
        subtitle={s.isPro ? "Pro Dükkan aktif. Dükkan sayfanı kişiselleştirebilirsin." : "Tatil modu ve paket indirimi herkese ücretsiz. Dükkan profili ve toplu araçlar Pro Dükkan ile açılır."}
        actions={<Link href={`/ikinci-el/satici/${key}`} className="glass-btn text-xs">Dükkan sayfamı gör →</Link>}
      >
        <MarketNav userId={user.id} at="/ikinci-el/ayarlar" />
      </PageHero>
      <PageBand tone="wh">
        <SellerSettingsForm s={s} />
      </PageBand>
    </>
  );
}
