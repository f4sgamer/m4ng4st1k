import type { Metadata } from "next";
import Link from "next/link";
import { MarketNav } from "@/components/market/MarketNav";
import { PageBand, PageHero } from "@/components/PageBand";
import { requireUser } from "@/lib/auth";
import { isProSeller } from "@/lib/market-revenue";
import { sellerStats } from "@/lib/market-insights";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Satış İstatistiklerim", robots: { index: false } };

export default async function StatsPage() {
  const user = await requireUser("/ikinci-el/istatistik");
  const [st, pro] = await Promise.all([sellerStats(user.id), isProSeller(user.id)]);
  const t = st.totals;
  const tiles: [string, string][] = [
    ["Son 30 gün ciro", formatPrice(t.revenue30)],
    ["Son 30 gün net kazanç", formatPrice(t.net30)],
    ["Son 30 gün sipariş", String(t.orders30)],
    ["Toplam tamamlanan satış", String(t.completed)],
    ["Yayındaki ilan", String(t.active)],
    ["Toplam görüntülenme", String(t.views)],
    ["Favori", String(t.favorites)],
    ["Teklif kabul oranı", t.acceptRate === null ? "–" : `%${Math.round(t.acceptRate * 100)}`],
  ];
  const salesDays = st.daily.filter((d) => d.orders > 0);
  return (
    <>
      <PageHero tone="yl" crumbs={[{ label: "İkinci El Pazarı", href: "/ikinci-el" }, { label: "İstatistik" }]} title="Satış istatistiklerim" subtitle="Hangi ilanın ilgi gördüğünü, hangisinin öne çıkarılması gerektiğini gör.">
        <MarketNav userId={user.id} at="/ikinci-el/istatistik" />
      </PageHero>
      <PageBand tone="wh" innerClassName="space-y-8">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {tiles.map(([k, v]) => (
            <div key={k} className="mag-panel p-4">
              <dt className="text-xs font-bold text-muted">{k}</dt>
              <dd className="mt-1 font-display text-2xl">{v}</dd>
            </div>
          ))}
        </dl>
        <section className="space-y-3">
          <h2 className="mag-section-h2">İlan bazında performans</h2>
          {!pro ? (
            <div className="mag-panel p-5 text-sm">
              İlan bazında görüntülenme → favori → teklif dönüşümü ve günlük satış dökümü <b>Pro Dükkan</b> özelliğidir. <Link className="book-a" href="/ikinci-el/cuzdan#pro">Pro'ya geç →</Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] text-left text-xs">
                <thead><tr className="border-b-2 border-line"><th className="py-2">İlan</th><th>Fiyat</th><th>Gün</th><th>Görüntülenme</th><th>Favori</th><th>Teklif</th><th>Dönüşüm</th><th /></tr></thead>
                <tbody>
                  {st.perListing.map((l) => {
                    const conv = l.views ? Math.round(((l.favorites + l.offers) / l.views) * 100) : 0;
                    const hint = l.status === "active" && !l.promoted && l.ageDays >= 7 && l.views < 20;
                    return (
                      <tr key={l.id} className="border-b border-line">
                        <td className="py-2"><Link className="book-a" href={`/ikinci-el/${l.slug}`}>{l.title}</Link></td>
                        <td>{formatPrice(l.price)}</td><td>{l.ageDays}</td><td>{l.views}</td><td>{l.favorites}</td><td>{l.offers}</td><td>%{conv}</td>
                        <td>{hint ? <Link className="mag-badge mag-badge-yl" href={`/ikinci-el/one-cikar/${l.id}`}>Az görüldü → öne çıkar</Link> : l.promoted ? <span className="mag-badge mag-badge-ok">Öne çıkan</span> : null}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <h3 className="mt-6 font-display text-lg">Son 30 günde satış yapılan günler</h3>
              {!salesDays.length ? <p className="text-xs text-muted">Son 30 günde tamamlanan satış yok.</p> : (
                <ul className="mt-2 grid gap-1 text-xs sm:grid-cols-3">
                  {salesDays.map((d) => <li key={d.day} className="flex justify-between border-b border-line py-1"><span>{new Date(d.day).toLocaleDateString("tr-TR")}</span><b>{d.orders} satış · {formatPrice(d.revenue)}</b></li>)}
                </ul>
              )}
            </div>
          )}
        </section>
      </PageBand>
    </>
  );
}
