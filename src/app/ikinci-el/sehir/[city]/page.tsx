import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MarketGrid } from "@/components/market/MarketCard";
import { PageBand, PageHero } from "@/components/PageBand";
import { listMarketListings } from "@/lib/market";
import { SAFE_MEETUP_TIPS, cityFromSlug } from "@/lib/market-shared";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ city: string }>; searchParams: Promise<{ sayfa?: string; teslimat?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = (await params).city;
  const city = cityFromSlug(slug);
  if (!city) return { title: "Şehir bulunamadı", robots: { index: false } };
  return pageMeta({
    title: `${city} İkinci El Manga — Elden Teslim, %0 Komisyon`,
    description: `${city}'da satılık ikinci el manga ve setler. Yüz yüze elden teslimde komisyon yok; kargolu alımda güvenli ödeme.`,
    path: `/ikinci-el/sehir/${slug}`,
  });
}

export default async function CityMarketPage({ params, searchParams }: Props) {
  const slug = (await params).city;
  const city = cityFromSlug(slug);
  if (!city) notFound();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.sayfa) || 1);
  const delivery = sp.teslimat === "elden" ? "elden" : "";
  const { items, total } = await listMarketListings({ city, delivery, page, limit: 24 });
  const pages = Math.max(1, Math.ceil(total / 24));
  return (
    <>
      <PageHero tone="yl" crumbs={[{ label: "İkinci El Pazarı", href: "/ikinci-el" }, { label: city }]} title={`${city} ikinci el manga`} subtitle={`${total} ilan. Aynı şehirde elden teslimde ne alıcıdan ne satıcıdan ücret alınır.`}>
        <div className="mag-tabs">
          <Link href="?" className={`tab text-xs ${!delivery ? "tab-on" : ""}`}>Tümü</Link>
          <Link href="?teslimat=elden" className={`tab text-xs ${delivery ? "tab-on" : ""}`}>Sadece elden teslim</Link>
        </div>
      </PageHero>
      <PageBand tone="wh" innerClassName="space-y-6">
        {items.length ? <MarketGrid items={items} /> : <p className="text-sm text-muted">{city} için şu an ilan yok. <Link className="book-a" href="/ikinci-el/sat">İlk ilanı sen ver</Link></p>}
        {pages > 1 && (
          <nav className="flex justify-center gap-3 text-xs" aria-label="Sayfalar">
            {page > 1 && <Link className="glass-btn" href={`?sayfa=${page - 1}${delivery ? "&teslimat=elden" : ""}`}>‹ Önceki</Link>}
            <span className="mag-badge mag-badge-muted">{page} / {pages}</span>
            {page < pages && <Link className="glass-btn" href={`?sayfa=${page + 1}${delivery ? "&teslimat=elden" : ""}`}>Sonraki ›</Link>}
          </nav>
        )}
        <aside className="mag-panel p-4 text-xs">
          <h2 className="font-display text-base">Güvenli elden teslim</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">{SAFE_MEETUP_TIPS.map((t) => <li key={t}>{t}</li>)}</ul>
        </aside>
      </PageBand>
    </>
  );
}
