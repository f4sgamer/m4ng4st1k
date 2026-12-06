import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSeries, newsForSeries, seriesOffers, seriesVolumes } from "@/db/queries";
import { MarketplaceLinks } from "@/components/MarketplaceLinks";
import { PageBand, PageHero } from "@/components/PageBand";
import { SeriesCompleter } from "@/components/SeriesCompleter";
import { marketplaceLinksForSeries } from "@/lib/affiliate-server";
import { currentUser } from "@/lib/auth";
import { SHOW_SECONDHAND, SITE_URL } from "@/lib/config";
import { marketListingsForSeries } from "@/lib/market";
import { CONDITIONS } from "@/lib/market-shared";
import { mineFor } from "@/lib/mine";
import { formatPrice, volumeShort } from "@/lib/text";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ basla?: string }> };

function shortDayMonth(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    timeZone: "Europe/Istanbul",
  }).format(d);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await getSeries((await params).slug);
  if (!s) return { title: "Bulunamadı" };
  return {
    title: `${s.title} manga serisi en ucuz fiyatlar`,
    description: `${s.title} serisinin tüm ciltleri, en ucuz fiyatları, anime devam rehberi ve seriyi en ucuza tamamlama hesabı.`,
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

      <PageHero
        tone="yl"
        crumbs={[
          { label: "Ana sayfa", href: "/" },
          { label: "Seriler", href: "/manga" },
          { label: s.title },
        ]}
        eyebrow={
          <span className={`mag-badge ${s.status === "completed" ? "mag-badge-ok" : "mag-badge-ink"}`}>
            {s.status === "completed" ? "Türkiye'de Tamamlandı" : "Devam Ediyor"}
          </span>
        }
        title={s.title}
        subtitle={
          <>
            {s.author && `${s.author} · `}
            <Link href={`/yayinevi/${s.publisherSlug}`} className="font-extrabold underline decoration-2 underline-offset-3">
              {s.publisher}
            </Link>
            {" · "}
            {[`Türkiye: ${vols.length} cilt`, jpLabel].filter(Boolean).join(" · ")}
          </>
        }
        actions={
          <Link
            href={`/oneri-asistani?sor=${encodeURIComponent(`${s.title} serisini çok sevdim; ona benzer atmosferde ama farklı 3–4 manga önerir misin?`)}`}
            className="btn-primary text-xs"
          >
            <svg viewBox="0 0 24 24" className="size-3.5 shrink-0" fill="currentColor" aria-hidden>
              <path d="M12 2l2.1 6.3L20.5 10l-6.4 1.7L12 18l-2.1-6.3L3.5 10l6.4-1.7z" />
            </svg>
            Benzerlerini AI Asistan&apos;a sor →
          </Link>
        }
      >
        {s.genres.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {s.genres.map((g) => (
              <span key={g} className="mag-badge mag-badge-muted">{g}</span>
            ))}
          </div>
        )}
        {s.description && <p className="max-w-3xl text-sm leading-relaxed opacity-90">{s.description}</p>}
      </PageHero>

      <PageBand tone="wh" innerClassName="space-y-6">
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

        {marketLinks.length > 0 && (
          <MarketplaceLinks links={marketLinks} subject={`${s.title} set ve ciltleri`} compact />
        )}
      </PageBand>

      {SHOW_SECONDHAND && (
        <PageBand tone="yl" ariaLabel={`${s.title} ikinci el pazarı`}>
          <div className="mag-hd">
            <div>
              <h2>{s.title} ikinci el pazarı</h2>
              <p className="mag-sm mt-1">Üyelerimizden şeffaf ve güvenceli ikinci el ciltler ve setler</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/ikinci-el/sat?seri=${s.slug}`} className="btn-primary !border-none text-xs">
                Elinde varsa sat →
              </Link>
              <Link href={`/ikinci-el?q=${encodeURIComponent(s.title)}`} className="glass-btn text-xs">
                Tüm ikinci eller
              </Link>
            </div>
          </div>

          {used.length > 0 ? (
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {used.map((u) => (
                <li key={u.id}>
                  <Link href={`/ikinci-el/${u.slug}`} prefetch={false} className="glass-card flex h-full flex-col p-4">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="mag-badge mag-badge-muted">{CONDITIONS[u.condition]?.short ?? u.condition}</span>
                      <span className="truncate font-bold text-muted">{u.city}</span>
                    </div>
                    <p className="mt-2.5 line-clamp-2 text-sm font-extrabold">{u.title}</p>
                    <div className="mt-auto flex items-baseline justify-between pt-3">
                      <p className="mag-price text-xl text-price">{formatPrice(u.price)}</p>
                      <span className="text-xs text-muted">{u.sellerName}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mag-sm font-semibold">Bu seride henüz ikinci el ilan yok.</p>
          )}
        </PageBand>
      )}

      {relatedNews.length > 0 && (
        <section className="mag-sec mag-gn border-t-[3px] border-[var(--mag-border)]" aria-labelledby="seri-haberleri">
          <div className="mag-in">
            <div className="mag-hd">
              <h2 id="seri-haberleri">{s.title} haberleri</h2>
              <Link href="/haberler">Tüm haberler</Link>
            </div>
            <ul className="mag-toc mag-toc-grid mag-nw">
              {relatedNews.map((n) => (
                <li key={n.id}>
                  <Link href={`/haberler/${n.slug}`} prefetch={false}>
                    <span className="mag-sm">
                      <b>{shortDayMonth(n.publishedAt)}</b>
                    </span>
                    <span>
                      <b>{n.title}</b>
                      <span className="mag-sm">{n.source}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}
