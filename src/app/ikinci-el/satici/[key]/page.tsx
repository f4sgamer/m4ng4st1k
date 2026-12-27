import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";
import { MarketGrid } from "@/components/market/MarketCard";
import { FollowSellerButton } from "@/components/market/ListingToolbar";
import { PageBand, PageHero } from "@/components/PageBand";
import { rows } from "@/db/client";
import { currentUser } from "@/lib/auth";
import { SITE_URL } from "@/lib/config";
import { listMarketListings } from "@/lib/market";
import { sellerProfile } from "@/lib/market-insights";
import { sellerReviews } from "@/lib/market-orders";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ key: string }>; searchParams: Promise<{ sayfa?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await sellerProfile(decodeURIComponent((await params).key));
  if (!p) return { title: "Satıcı bulunamadı", robots: { index: false } };
  return {
    ...pageMeta({
    title: `${p.name} — İkinci El Manga Dükkanı`,
    description: `${p.name}: ${p.activeListings} ilan, ${p.sales} başarılı satış${p.rating ? `, ★${p.rating} puan` : ""}. Mangastik İkinci El Pazarı'nda güvenli ödeme ile al.`,
    path: `/ikinci-el/satici/${p.key}`,
    }),
    robots: p.activeListings ? undefined : { index: false },
  };
}

export default async function SellerShopPage({ params, searchParams }: Props) {
  const p = await sellerProfile(decodeURIComponent((await params).key));
  if (!p) notFound();
  const page = Math.max(1, Number((await searchParams).sayfa) || 1);
  const user = await currentUser();
  const isOwner = user?.id === p.id;
  const [{ items, total }, reviews, follow] = await Promise.all([
    p.onVacation && !isOwner ? Promise.resolve({ items: [], total: 0 }) : listMarketListings({ sellerId: p.id, page, limit: 24, sort: "yeni" }),
    sellerReviews(p.id, 12),
    user && !isOwner ? rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM market_seller_follows WHERE follower_id = ${user.id} AND seller_id = ${p.id}`) : Promise.resolve([]),
  ]);
  const pages = Math.max(1, Math.ceil(total / 24));
  const since = new Date(p.memberSince).toLocaleDateString("tr-TR", { month: "long", year: "numeric" });
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Store",
    name: p.name,
    url: `${SITE_URL}/ikinci-el/satici/${p.key}`,
    ...(p.rating && p.reviewCount ? { aggregateRating: { "@type": "AggregateRating", ratingValue: p.rating, reviewCount: p.reviewCount, bestRating: 5 } } : {}),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <PageHero
        tone="yl"
        crumbs={[{ label: "İkinci El Pazarı", href: "/ikinci-el" }, { label: p.name }]}
        eyebrow={
          <span className="flex flex-wrap gap-1">
            {p.isPro && <span className="mag-badge mag-badge-ink">Pro dükkan</span>}
            {p.badges.map((b) => <span key={b} className="mag-badge mag-badge-ok">{b}</span>)}
          </span>
        }
        title={p.name}
        subtitle={`${since} tarihinden beri üye · ${p.sales} başarılı satış · ${p.rating ? `★${p.rating} (${p.reviewCount} değerlendirme)` : "henüz değerlendirme yok"} · ${p.followers} takipçi${p.avgShipHours !== null ? ` · ort. kargolama ${p.avgShipHours < 24 ? "24 saatten kısa" : `${Math.round(p.avgShipHours / 24)} gün`}` : ""}`}
        actions={
          <>
            {!isOwner && <FollowSellerButton sellerId={p.id} following={Boolean(follow[0]?.n)} isLoggedIn={Boolean(user)} />}
            {isOwner && <Link href="/ikinci-el/ayarlar" className="glass-btn text-xs">Dükkanı düzenle</Link>}
            {p.handle && p.shelfPublic && <Link href={`/raf/${p.handle}`} className="glass-btn text-xs">Rafını gör</Link>}
          </>
        }
      >
        {p.shopBio && <p className="mag-panel max-w-2xl p-4 text-sm whitespace-pre-line">{p.shopBio}</p>}
        {p.bundleMin >= 2 && p.bundlePct > 0 && (
          <p className="mag-badge mag-badge-yl w-fit">Paket indirimi: {p.bundleMin}+ ilan birlikte alınca %{p.bundlePct} indirim</p>
        )}
      </PageHero>
      <PageBand tone="wh" innerClassName="space-y-8">
        {p.onVacation && (
          <div className="mag-panel p-5 text-sm">
            <b>Satıcı tatilde</b>{p.vacationUntil ? ` (${new Date(p.vacationUntil).toLocaleDateString("tr-TR")} tarihine kadar)` : ""}. İlanları geçici olarak gizli.
            {p.vacationNote && <p className="mt-1 text-muted">“{p.vacationNote}”</p>}
            {!isOwner && user && <p className="mt-2 text-xs">Takip edersen döndüğünde yeni ilanlarından haberdar olursun.</p>}
          </div>
        )}
        <section className="space-y-3">
          <h2 className="mag-section-h2">Satıştaki ilanlar ({total})</h2>
          {items.length ? <MarketGrid items={items} /> : !p.onVacation && <p className="text-sm text-muted">Şu an satışta ilan yok.</p>}
          {pages > 1 && (
            <nav className="flex justify-center gap-3 text-xs" aria-label="Sayfalar">
              {page > 1 && <Link className="glass-btn" href={`?sayfa=${page - 1}`}>‹ Önceki</Link>}
              <span className="mag-badge mag-badge-muted">{page} / {pages}</span>
              {page < pages && <Link className="glass-btn" href={`?sayfa=${page + 1}`}>Sonraki ›</Link>}
            </nav>
          )}
        </section>
        <section className="space-y-3">
          <h2 className="mag-section-h2">Alıcı değerlendirmeleri</h2>
          {!reviews.length ? <p className="text-sm text-muted">Henüz değerlendirme yok. Değerlendirmeler yalnızca tamamlanmış gerçek siparişlerden gelir.</p> : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {reviews.map((r) => (
                <li key={r.id} className="mag-panel p-4 text-sm">
                  <p className="font-bold">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)} <span className="text-xs font-medium text-muted">· {r.reviewerName} · {new Date(r.createdAt).toLocaleDateString("tr-TR")}</span></p>
                  {r.comment && <p className="mt-1">{r.comment}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </PageBand>
    </>
  );
}
