import type { Metadata } from "next";
import Link from "next/link";
import { MarketNav } from "@/components/market/MarketNav";
import { DeleteSearchButton, SavedSearchForm } from "@/components/market/SavedSearchForm";
import { PageBand, PageHero } from "@/components/PageBand";
import { requireUser } from "@/lib/auth";
import { favoriteListings, followedSellers, savedSearches } from "@/lib/market-social";
import { LISTING_STATUS_LABELS } from "@/lib/market-shared";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Favoriler & Alarmlar", robots: { index: false } };

export default async function FollowPage() {
  const user = await requireUser("/ikinci-el/takip");
  const [favs, searches, sellers] = await Promise.all([favoriteListings(user.id), savedSearches(user.id), followedSellers(user.id)]);
  return (
    <>
      <PageHero tone="yl" crumbs={[{ label: "İkinci El Pazarı", href: "/ikinci-el" }, { label: "Favoriler & Alarmlar" }]} title="Favoriler & Alarmlar" subtitle="Aradığın cilt ilana çıktığında, favorinin fiyatı düştüğünde veya takip ettiğin satıcı yeni ilan verdiğinde ilk sen öğren.">
        <MarketNav userId={user.id} at="/ikinci-el/takip" />
      </PageHero>
      <PageBand tone="wh" innerClassName="space-y-8">
        <section className="mag-panel space-y-4 p-5">
          <h2 className="mag-section-h2">“Arıyorum” alarmları ({searches.length})</h2>
          <SavedSearchForm />
          <ul className="divide-y divide-line text-sm">
            {searches.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <b>{s.seriesTitle ? `${s.seriesTitle}${s.volumeLabel ? ` ${s.volumeLabel}` : ""}` : `“${s.q}”`}</b>
                  {s.q && s.seriesTitle && ` · “${s.q}”`}
                  {s.maxPrice && ` · en fazla ${formatPrice(s.maxPrice)}`}
                  {s.city && ` · ${s.city}`}
                </span>
                <span className="flex items-center gap-2">
                  {s.matches > 0 && (
                    <Link className="book-a text-xs font-bold" href={s.seriesSlug ? `/ikinci-el/seri/${s.seriesSlug}` : `/ikinci-el?q=${encodeURIComponent(s.q ?? "")}`}>{s.matches} ilan var</Link>
                  )}
                  <DeleteSearchButton id={s.id} />
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="mag-section-h2">Favori ilanlar ({favs.length})</h2>
          {!favs.length ? (
            <p className="mag-panel p-5 text-xs text-muted">İlan sayfalarında ♡ ile favoriye ekle; fiyat düşünce ve satıcı sana özel fiyat verince haber alırsın.</p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {favs.map((f) => (
                <li key={f.id}>
                  <Link href={`/ikinci-el/${f.slug}`} className={`mag-panel flex gap-3 p-3 hover:bg-bg ${f.status !== "active" ? "opacity-60" : ""}`}>
                    <div className="size-16 shrink-0 overflow-hidden rounded-xl border border-line bg-bg">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {f.photo && <img src={f.photo} alt="" className="h-full w-full object-cover" />}
                    </div>
                    <div className="min-w-0 text-xs">
                      <p className="line-clamp-2 font-extrabold">{f.title}</p>
                      <p className="mag-price text-base text-price">{formatPrice(f.price)}</p>
                      {f.previousPrice && f.previousPrice > f.price && <p className="font-bold text-drop">Fiyatı düştü!</p>}
                      {f.status !== "active" && <p className="text-muted">{LISTING_STATUS_LABELS[f.status] ?? f.status}</p>}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="mag-section-h2">Takip ettiğin satıcılar ({sellers.length})</h2>
          {!sellers.length ? (
            <p className="mag-panel p-5 text-xs text-muted">Sevdiğin satıcıları dükkan sayfalarından takip et; yeni ilan verdiklerinde haber alırsın.</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {sellers.map((s) => (
                <li key={s.sellerId}>
                  <Link href={`/ikinci-el/satici/${s.key}`} className="glass-btn text-xs">{s.isPro && "PRO · "}{s.name} ({s.active} ilan)</Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </PageBand>
    </>
  );
}
