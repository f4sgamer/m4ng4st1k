import type { Metadata } from "next";
import { MarketNav } from "@/components/market/MarketNav";
import { CouponForm, ProPlans, TopupForm } from "@/components/market/WalletPanel";
import { PageBand, PageHero } from "@/components/PageBand";
import { requireUser } from "@/lib/auth";
import { bankInfo, sellerSettings, userTopups, walletBalance, walletHistory } from "@/lib/market-revenue";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Cüzdan & Pro Dükkan", robots: { index: false } };

const KIND: Record<string, string> = {
  topup: "Bakiye yükleme", bonus: "Yükleme bonusu", promotion: "Öne çıkarma", subscription: "Pro Dükkan", coupon: "Kupon", refund: "İade", admin: "Mangastik tanımı",
};

export default async function WalletPage() {
  const user = await requireUser("/ikinci-el/cuzdan");
  const [balance, history, topups, settings] = await Promise.all([walletBalance(user.id), walletHistory(user.id), userTopups(user.id), sellerSettings(user.id)]);
  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[{ label: "İkinci El Pazarı", href: "/ikinci-el" }, { label: "Cüzdan & Pro" }]}
        title="Cüzdan & Pro Dükkan"
        subtitle="Mangastik bakiyesi ilanlarını öne çıkarmak ve Pro Dükkan aboneliği için kullanılır. Satış kazançların ve sipariş ödemeleri bakiyeden bağımsızdır."
      >
        <MarketNav userId={user.id} at="/ikinci-el/cuzdan" />
      </PageHero>
      <PageBand tone="wh" innerClassName="space-y-8">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <section className="mag-panel space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="mag-section-h2">Bakiye</h2>
              <p className="mag-price text-3xl text-price">{formatPrice(balance)}</p>
            </div>
            <TopupForm bank={bankInfo()} topups={topups} />
          </section>
          <section className="mag-panel space-y-3 p-5">
            <h2 className="font-display text-lg">Kupon kodu</h2>
            <p className="text-xs text-muted">Kampanya kuponları bakiyene eklenir. Alıcı güvencesi indirim kuponları sipariş ekranında kullanılır.</p>
            <CouponForm />
          </section>
        </div>

        <section id="pro" className="mag-panel-hard space-y-4 p-5 sm:p-6">
          <h2 className="mag-section-h2">Pro Dükkan</h2>
          <ProPlans isPro={settings.isPro} proUntil={settings.proUntil} balance={balance} />
        </section>

        <section className="mag-panel p-5">
          <h2 className="font-display text-lg">Hesap hareketleri</h2>
          {!history.length ? (
            <p className="mt-2 text-xs text-muted">Henüz hareket yok.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line text-xs">
              {history.map((h) => (
                <li key={h.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span><b>{KIND[h.kind] ?? h.kind}</b>{h.note ? ` · ${h.note}` : ""}</span>
                  <span className="flex gap-3">
                    <span className="text-muted">{new Date(h.createdAt).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" })}</span>
                    <b className={h.amount >= 0 ? "text-drop" : "text-price"}>{h.amount >= 0 ? "+" : ""}{formatPrice(h.amount)}</b>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </PageBand>
    </>
  );
}
