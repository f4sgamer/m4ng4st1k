import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";
import { MarketCard, MarketGrid } from "@/components/market/MarketCard";
import { SavedSearchForm } from "@/components/market/SavedSearchForm";
import { PageBand, PageHero } from "@/components/PageBand";
import { rows } from "@/db/client";
import { currentUser } from "@/lib/auth";
import { cheapestForVolumes, listMarketListings, marketListingsForSeries } from "@/lib/market";
import { missingVolumeIds, usedPriceStats } from "@/lib/market-insights";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ sayfa?: string; sirala?: string }> };

const getSeries = async (slug: string) =>
  (await rows<{ id: number; slug: string; title: string; volumeCount: number }>(sql`
    SELECT s.id, s.slug, s.title, (SELECT count(*)::int FROM volumes v WHERE v.series_id = s.id) AS "volumeCount" FROM series s WHERE s.slug = ${slug}`))[0] ?? null;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await getSeries((await params).slug);
  if (!s) return { title: "Seri bulunamadı", robots: { index: false } };
  const st = await usedPriceStats({ seriesId: s.id });
  return {
    ...pageMeta({
    title: `İkinci El ${s.title} Manga — ${st.active} İlan${st.activeMin ? `, ${formatPrice(st.activeMin)}'den başlayan` : ""}`,
    description: `${s.title} ikinci el cilt ve setleri: güvenli ödeme, kondisyon fotoğrafları, sıfır fiyatıyla kıyas. Eksik ciltlerini ucuza tamamla.`,
    path: `/ikinci-el/seri/${s.slug}`,
    }),
    robots: st.active ? undefined : { index: false },
  };
}

export default async function SeriesMarketPage({ params, searchParams }: Props) {
  const s = await getSeries((await params).slug);
  if (!s) notFound();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.sayfa) || 1);
  const sort = sp.sirala === "ucuz" ? "ucuz" : "yeni";
  const user = await currentUser();
  const [promoted, { items, total }, stats, missing] = await Promise.all([
    page === 1 ? marketListingsForSeries(s.id, 4).then((x) => x.filter((i) => i.seriesTop)) : Promise.resolve([]),
    listMarketListings({ seriesId: s.id, page, limit: 24, sort }),
    usedPriceStats({ seriesId: s.id }),
    user ? missingVolumeIds(user.id, s.id) : Promise.resolve(null),
  ]);
  const fill = missing?.missing.length ? await cheapestForVolumes(missing.missing.map((v) => v.id)) : [];
  const fillTotal = fill.reduce((a, x) => a + x.price, 0);
  const promotedIds = new Set(promoted.map((x) => x.id));
  const pages = Math.max(1, Math.ceil(total / 24));

  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[{ label: "İkinci El Pazarı", href: "/ikinci-el" }, { label: s.title }]}
        title={`İkinci el ${s.title}`}
        subtitle={`${stats.active} aktif ilan${stats.activeMin ? ` · en ucuz ${formatPrice(stats.activeMin)}` : ""}${stats.sold ? ` · son 6 ayda ${stats.sold} satış, cilt başına ortalama ${formatPrice(stats.avg ?? 0)}` : ""}`}
        actions={
          <>
            <Link href={`/seri/${s.slug}`} className="glass-btn text-xs">Sıfır fiyatlarını gör</Link>
            <Link href="/ikinci-el/sat" className="btn-primary text-xs">Bu seriden sat</Link>
          </>
        }
      >
        <SavedSearchForm seriesId={s.id} label={`${s.title} için yeni ilan alarmı`} compact isLoggedIn={Boolean(user)} back={`/ikinci-el/seri/${s.slug}`} />
      </PageHero>
      <PageBand tone="wh" innerClassName="space-y-8">
        {missing && missing.owned > 0 && missing.missing.length > 0 && (
          <section className="mag-panel space-y-3 p-5">
            <h2 className="font-display text-lg">Serini tamamla: {missing.missing.length} eksik cildin var</h2>
            <p className="text-xs text-muted">
              Kitaplığına göre {missing.owned}/{s.volumeCount} cilde sahipsin. Eksiklerinden {fill.length} tanesi ikinci elde satışta
              {fill.length ? `; en ucuzlarının toplamı ${formatPrice(fillTotal)}.` : "."} Eksik: {missing.missing.slice(0, 20).map((v) => v.label ?? v.number).join(", ")}{missing.missing.length > 20 ? "…" : ""}
            </p>
            {fill.length > 0 && (
              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {fill.slice(0, 8).map((x) => <li key={x.id}><MarketCard item={x} headingLevel="h3" /></li>)}
              </ul>
            )}
          </section>
        )}
        {promoted.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-display text-lg">Seri vitrini <span className="text-[11px] font-medium text-muted">Reklam</span></h2>
            <MarketGrid items={promoted} />
          </section>
        )}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="mag-section-h2">Tüm ilanlar ({total})</h2>
            <div className="mag-tabs">
              <Link href="?" className={`tab text-xs ${sort === "yeni" ? "tab-on" : ""}`}>En yeni</Link>
              <Link href="?sirala=ucuz" className={`tab text-xs ${sort === "ucuz" ? "tab-on" : ""}`}>En ucuz</Link>
            </div>
          </div>
          {items.length ? <MarketGrid items={items.filter((x) => !promotedIds.has(x.id))} /> : <p className="text-sm text-muted">Bu seride şu an ilan yok. Alarm kur, ilk ilan gelince haber verelim.</p>}
          {pages > 1 && (
            <nav className="flex justify-center gap-3 text-xs" aria-label="Sayfalar">
              {page > 1 && <Link className="glass-btn" href={`?sayfa=${page - 1}${sort === "ucuz" ? "&sirala=ucuz" : ""}`}>‹ Önceki</Link>}
              <span className="mag-badge mag-badge-muted">{page} / {pages}</span>
              {page < pages && <Link className="glass-btn" href={`?sayfa=${page + 1}${sort === "ucuz" ? "&sirala=ucuz" : ""}`}>Sonraki ›</Link>}
            </nav>
          )}
        </section>
      </PageBand>
    </>
  );
}
