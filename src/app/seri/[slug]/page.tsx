import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSeries, newsForSeries, seriesOffers, seriesVolumes } from "@/db/queries";
import { SeriesCompleter } from "@/components/SeriesCompleter";
import { MarketplaceLinks } from "@/components/MarketplaceLinks";
import { marketplaceLinksForSeries } from "@/lib/affiliate-server";
import { currentUser } from "@/lib/auth";
import { SHOW_SECONDHAND, SITE_URL } from "@/lib/config";
import { marketListingsForSeries } from "@/lib/market";
import { CONDITIONS } from "@/lib/market-shared";
import { mineFor } from "@/lib/mine";
import { formatPrice, volumeShort } from "@/lib/text";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ basla?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await getSeries((await params).slug);
  if (!s) return { title: "Bulunamadı" };
  return {
    title: `${s.title} manga serisi en ucuz fiyatlar`,
    description: `${s.title} serisinin tüm ciltleri, en ucuz fiyatları ve seriyi en ucuza tamamlama hesabı.`,
    alternates: { canonical: `/seri/${s.slug}` },
  };
}

export default async function SeriesPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const s = await getSeries(slug);
  if (!s) notFound();
  const [vols, offers, user, used, relatedNews, marketLinks] = await Promise.all([
    seriesVolumes(s.slug),
    seriesOffers(s.id),
    currentUser(),
    SHOW_SECONDHAND ? marketListingsForSeries(s.id, 6) : Promise.resolve([]),
    newsForSeries(s.id, 3),
    marketplaceLinksForSeries({ id: s.id, title: s.title }),
  ]);
  const basla = Number(sp.basla);
  const initialFrom = Number.isInteger(basla) && basla > 1 && basla <= 500 ? basla : null;
  const jpLabel = s.jpVolumes
    ? `Orijinal: ${s.jpVolumes} cilt (${s.jpStatus === "completed" ? "tamamlandı" : s.jpStatus === "hiatus" ? "ara verdi" : "devam ediyor"})`
    : null;

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Ana sayfa", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Seriler", item: `${SITE_URL}/manga` },
      { "@type": "ListItem", position: 3, name: s.title, item: `${SITE_URL}/seri/${s.slug}` },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb).replace(/</g, "\\u003c") }} />
      <div className="glass p-5 sm:p-6">
        <nav aria-label="Konum" className="mb-2 flex items-center gap-1.5 text-xs text-muted">
          <Link href="/" className="hover:text-accent2">Ana sayfa</Link>
          <span>/</span>
          <Link href="/manga" className="hover:text-accent2">Seriler</Link>
          <span>/</span>
          <span className="text-ink">{s.title}</span>
        </nav>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="page-title">{s.title}</h1>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
            s.status === "completed"
              ? "bg-emerald-600/15 text-emerald-800 dark:text-emerald-300"
              : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
          }`}>
            {s.status === "completed" ? "Türkiye'de Tamamlandı" : "Devam Ediyor"}
          </span>
        </div>
        <p className="mt-2 text-sm text-muted">
          {s.author && `${s.author} · `}
          <Link href={`/yayinevi/${s.publisherSlug}`} className="book-a">{s.publisher}</Link>
          {" · "}
          {[
            `Türkiye: ${vols.length} cilt`,
            jpLabel,
          ].filter(Boolean).join(" · ")}
        </p>
        {s.genres.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {s.genres.map((g) => (
              <span key={g} className="glass-pill px-2.5 py-0.5 text-xs text-muted">{g}</span>
            ))}
          </div>
        )}
        {s.description && <p className="mt-3.5 max-w-2xl text-sm leading-relaxed text-muted">{s.description}</p>}
      </div>

      <div className="mt-6">
        <SeriesCompleter
          seriesId={s.id}
          slug={s.slug}
          mine={user && await mineFor(user.id, s.id)}
          offers={offers}
          animeNote={s.animeNote}
          animeResumeVolume={s.animeResumeVolume}
          initialFrom={initialFrom}
          volumes={vols.map((v) => ({ id: v.id, slug: v.slug, name: volumeShort(v.number, v.label), title: v.seriesTitle, number: v.number, coverUrl: v.coverUrl, borrowed: v.borrowed }))}
        />
      </div>

      {marketLinks.length > 0 && (
        <div className="mt-6">
          <MarketplaceLinks links={marketLinks} subject={`${s.title} set ve ciltleri`} compact />
        </div>
      )}

      {SHOW_SECONDHAND && (
        <section className="glass mt-10 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold">{s.title} ikinci el pazarı</h2>
              <p className="mt-0.5 text-xs text-muted">Üyelerimizden şeffaf ve güvenceli ikinci el ciltler ve setler</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/ikinci-el/sat?seri=${s.slug}`} className="btn-primary px-4 py-1.5 text-xs">
                Elinde varsa hemen sat →
              </Link>
              <Link href={`/ikinci-el?q=${encodeURIComponent(s.title)}`} className="glass-pill px-3.5 py-1.5 text-xs font-semibold">
                Tüm ikinci eller
              </Link>
            </div>
          </div>

          {used.length > 0 ? (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {used.map((u) => (
                <li key={u.id}>
                  <Link href={`/ikinci-el/${u.slug}`} prefetch={false} className="glass-card flex h-full flex-col p-4">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="rounded-full bg-bg px-2.5 py-0.5 font-semibold">{CONDITIONS[u.condition]?.short ?? u.condition}</span>
                      <span className="truncate text-muted">{u.city}</span>
                    </div>
                    <p className="mt-2 line-clamp-2 text-sm font-semibold">{u.title}</p>
                    <div className="mt-auto flex items-baseline justify-between pt-2">
                      <p className="font-mono text-base font-bold text-price">{formatPrice(u.price)}</p>
                      <span className="text-[11px] text-muted">{u.sellerName}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-muted">
              Bu seride henüz ikinci el ilan yok.
            </p>
          )}
        </section>
      )}

      {relatedNews.length > 0 && (
        <section className="mt-10">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-xl font-semibold">{s.title} haberleri</h2>
            <Link href="/haberler" className="text-sm font-medium text-accent2 hover:underline">
              Tüm haberler →
            </Link>
          </div>
          <ul className="grid gap-3 md:grid-cols-3">
            {relatedNews.map((n) => (
              <li key={n.id}>
                <Link href={`/haberler/${n.slug}`} prefetch={false} className="glass-card flex h-full flex-col p-4">
                  <p className="text-xs font-semibold text-accent2">{n.source}</p>
                  <p className="mt-1 line-clamp-2 text-sm font-semibold">{n.title}</p>
                  {n.summary && <p className="mt-1.5 line-clamp-2 text-xs text-muted">{n.summary}</p>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
