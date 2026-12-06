import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";
import { MarketNav } from "@/components/market/MarketNav";
import { PromotionPicker } from "@/components/market/PromotionPicker";
import { PageBand, PageHero } from "@/components/PageBand";
import { rows } from "@/db/client";
import { requireUser } from "@/lib/auth";
import { activePromotionsForListing, sellerSettings, showcaseAvailability, walletBalance } from "@/lib/market-revenue";
import { PROMOTION_LABELS } from "@/lib/market-shared";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "İlanı Öne Çıkar", robots: { index: false } };

export default async function PromotePage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const user = await requireUser(`/ikinci-el/one-cikar/${id}`);
  if (!Number.isInteger(id)) notFound();
  const [l] = await rows<{ id: number; slug: string; title: string; status: string; seriesId: number | null; views: number }>(sql`
    SELECT id, slug, title, status, series_id AS "seriesId", views FROM market_listings WHERE id = ${id} AND seller_id = ${user.id} AND status <> 'removed'`);
  if (!l) notFound();
  const [balance, settings, showcase, active] = await Promise.all([
    walletBalance(user.id), sellerSettings(user.id), showcaseAvailability(), activePromotionsForListing(l.id),
  ]);
  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[{ label: "İkinci El Pazarı", href: "/ikinci-el" }, { label: "Panelim", href: "/ikinci-el/panel" }, { label: "Öne çıkar" }]}
        title="İlanını öne çıkar"
        subtitle={`“${l.title}” · ${l.views} görüntülenme · Bakiyen: ${formatPrice(balance)}. Ana sayfada yalnızca Vitrin paketli ilanlar gösterilir (aynı anda en fazla ${showcase.slots} ilan, şu an ${showcase.used} dolu).`}
        actions={<Link href="/ikinci-el/cuzdan" className="btn-primary text-xs">Bakiye yükle</Link>}
      >
        <MarketNav userId={user.id} at="" />
      </PageHero>
      <PageBand tone="wh" innerClassName="space-y-6">
        {l.status !== "active" ? (
          <p className="mag-panel p-6 text-sm">Bu ilan şu an yayında değil. Önce panelden yeniden yayınla.</p>
        ) : (
          <>
            {active.length > 0 && (
              <div className="mag-panel p-4 text-xs">
                <b>Aktif paketler:</b>{" "}
                {active.map((a) => `${PROMOTION_LABELS[a.kind]} (${new Date(a.endsAt).toLocaleDateString("tr-TR")} tarihine kadar)`).join(" · ")}
                <span className="text-muted"> — Yeni alım mevcut sürenin sonuna eklenir.</span>
              </div>
            )}
            <PromotionPicker listingId={l.id} balance={balance} freeBumps={settings.freeBumps} showcaseFull={showcase.used >= showcase.slots && !active.some((a) => a.kind === "vitrin")} hasSeries={Boolean(l.seriesId)} />
            <p className="text-xs text-muted">
              Öne çıkarma yalnızca görünürlük sağlar; komisyon oranın değişmez. Ödemeler Mangastik bakiyenden düşülür ve iade edilmez (ilan kurallara aykırı bulunup kaldırılırsa kalan süre bakiye olarak iade edilir).
              {!settings.isPro && <> Sık satıyorsan <Link className="book-a" href="/ikinci-el/cuzdan#pro">Pro Dükkan</Link> ile her ay 4 ücretsiz yenileme kazan.</>}
            </p>
          </>
        )}
      </PageBand>
    </>
  );
}
