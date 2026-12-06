import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSeries, newsForSeries, relatedSeries, seriesOffers, seriesVolumes, type SeriesInfo, type VolumeCard } from "@/db/queries";
import { MarketplaceLinks } from "@/components/MarketplaceLinks";
import { PageBand, PageHero } from "@/components/PageBand";
import { SeriesCompleter } from "@/components/SeriesCompleter";
import { marketplaceLinksForSeries } from "@/lib/affiliate-server";
import { currentUser } from "@/lib/auth";
import { SHOW_SECONDHAND, SITE_URL } from "@/lib/config";
import { marketListingsForSeries } from "@/lib/market";
import { CONDITIONS } from "@/lib/market-shared";
import { mineFor } from "@/lib/mine";
import { breadcrumbLd, clip, faqLd, ldJson, pageMeta } from "@/lib/seo";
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

const JP_STATUS: Record<string, string> = { completed: "tamamlandı", hiatus: "ara verdi", ongoing: "devam ediyor" };

/** Seri sayfası için arama niyetine yönelik özet sayılar (kaç cilt, en ucuz cilt, tüm seri maliyeti). */
function seriesFacts(vols: VolumeCard[]) {
  const priced = vols.filter((v) => v.price !== null);
  const cheapest = priced.reduce<VolumeCard | null>((a, v) => (a === null || (v.price ?? 0) < (a.price ?? 0) ? v : a), null);
  const total = priced.reduce((sum, v) => sum + (v.price ?? 0), 0);
  const latest = [...vols].sort((a, b) => (b.releaseDate ?? "").localeCompare(a.releaseDate ?? "") || b.number - a.number)[0] ?? null;
  return { count: vols.length, priced: priced.length, cheapest, total, latest };
}

function seriesFaq(s: SeriesInfo, vols: VolumeCard[]): { q: string; a: string }[] {
  const f = seriesFacts(vols);
  const out: { q: string; a: string }[] = [];
  const jp = s.jpVolumes ? ` Orijinal Japonca seri ${s.jpVolumes} cilt ve ${JP_STATUS[s.jpStatus ?? "ongoing"] ?? "devam ediyor"}.` : "";
  out.push({
    q: `${s.title} Türkçe kaç cilt?`,
    a: `${s.title} Türkiye'de ${s.publisher} tarafından yayımlanıyor ve şu ana kadar ${f.count} cildi çıktı.${jp} Türkçe baskı ${s.status === "completed" ? "tamamlandı" : "devam ediyor"}.`,
  });
  if (f.cheapest?.price != null) {
    out.push({
      q: `${s.title} en ucuz nereden alınır?`,
      a: `Şu anda en ucuz ${s.title} cildi ${volumeShort(f.cheapest.number, f.cheapest.label)}: ${formatPrice(f.cheapest.price)} ile ${f.cheapest.store}. Mangastik ${s.title} serisinin her cildini Türkiye'deki kitapçılarda anlık karşılaştırır.`,
    });
  }
  if (f.priced > 1) {
    out.push({
      q: `${s.title} serisinin tamamı kaç TL?`,
      a: `Stokta olan ${f.priced} cildin en ucuz fiyatlarının toplamı ${formatPrice(f.total)}. Kargo dahil en ucuz mağaza kombinasyonunu sayfadaki "seriyi tamamla" hesaplayıcısıyla bulabilirsin.`,
    });
  }
  if (s.animeNote || s.animeResumeVolume) {
    out.push({
      q: `${s.title} animesi nerede bitti, mangaya hangi ciltten devam etmeliyim?`,
      a: [s.animeNote, s.animeResumeVolume ? `Animeyi izlediysen mangaya ${s.animeResumeVolume}. ciltten devam edebilirsin.` : null].filter(Boolean).join(" "),
    });
  }
  out.push({
    q: `${s.title} Türkçe hangi yayınevinden çıkıyor?`,
    a: `${s.title} Türkçe mangası ${s.publisher} tarafından yayımlanıyor.${s.author ? ` Yazar/çizer: ${s.author}.` : ""}`,
  });
  if (f.latest) {
    out.push({
      q: `${s.title} yeni cilt ne zaman çıkacak?`,
      a: `Son çıkan Türkçe cilt ${volumeShort(f.latest.number, f.latest.label)}${f.latest.releaseDate ? ` (${shortDayMonth(f.latest.releaseDate)})` : ""}. Yeni ciltleri ve ön siparişleri Mangastik manga çıkış takviminden takip edebilir, seriyi takibe alıp bildirim alabilirsin.`,
    });
  }
  return out;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await getSeries((await params).slug);
  if (!s) return { title: "Bulunamadı" };
  const vols = await seriesVolumes(s.slug);
  const f = seriesFacts(vols);
  const alt = s.aliases.filter((a) => a.toLocaleLowerCase("tr") !== s.title.toLocaleLowerCase("tr")).slice(0, 2);
  const cover = vols.find((v) => v.coverUrl)?.coverUrl;
  return pageMeta({
    title: `${s.title} Türkçe Manga — ${f.count} Cilt, En Ucuz Fiyat`,
    ogTitle: `${s.title} Türkçe manga: tüm ciltler ve en ucuz fiyatlar`,
    description: clip(
      `${s.title}${alt.length ? ` (${alt.join(", ")})` : ""} Türkçe manga serisi, ${s.publisher}: Türkiye'de ${f.count} cilt` +
        `${f.cheapest?.price != null ? `, en ucuz cilt ${formatPrice(f.cheapest.price)}` : ""}. ` +
        `Tüm ciltlerin fiyatlarını karşılaştır${s.animeResumeVolume ? `, animeden sonra mangaya ${s.animeResumeVolume}. ciltten devam et` : ""}, seriyi en ucuza tamamla.`,
      300,
    ),
    path: `/seri/${s.slug}`,
    keywords: [
      `${s.title} manga`, `${s.title} türkçe`, `${s.title} kaç cilt`, `${s.title} fiyat`, `${s.title} set`,
      ...(s.animeNote ? [`${s.title} anime devamı`] : []),
      ...alt.map((a) => `${a} manga`),
      s.publisher,
    ],
    ...(cover && { images: [{ url: cover, alt: `${s.title} 1. cilt kapağı` }] }),
  });
}

export default async function SeriesPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const s = await getSeries(slug);
  if (!s) notFound();
  const [vols, offers, user, used, relatedNews, marketLinks, related] = await Promise.all([
    seriesVolumes(s.slug),
    seriesOffers(s.id),
    currentUser(),
    SHOW_SECONDHAND ? marketListingsForSeries(s.id, 6) : Promise.resolve([]),
    newsForSeries(s.id, 3),
    marketplaceLinksForSeries({ id: s.id, title: s.title }),
    relatedSeries(s.id, 8),
  ]);
  const basla = Number(sp.basla);
  const initialFrom = Number.isInteger(basla) && basla > 1 && basla <= 500 ? basla : null;
  const jpLabel = s.jpVolumes
    ? `Orijinal: ${s.jpVolumes} cilt (${s.jpStatus === "completed" ? "tamamlandı" : s.jpStatus === "hiatus" ? "ara verdi" : "devam ediyor"})`
    : null;

  const faq = seriesFaq(s, vols);
  const facts = seriesFacts(vols);
  const pageUrl = `${SITE_URL}/seri/${s.slug}`;
  const jsonLd = [
    breadcrumbLd([
      { name: "Ana sayfa", path: "/" },
      { name: "Seriler", path: "/manga" },
      { name: s.title, path: `/seri/${s.slug}` },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "BookSeries",
      "@id": `${pageUrl}#seri`,
      name: s.title,
      url: pageUrl,
      ...(s.aliases.length > 0 && { alternateName: s.aliases }),
      ...(s.author && { author: s.author.split(/\s*[,&]\s*/).filter(Boolean).map((name) => ({ "@type": "Person", name })) }),
      publisher: { "@type": "Organization", name: s.publisher, url: `${SITE_URL}/yayinevi/${s.publisherSlug}` },
      inLanguage: "tr",
      ...(s.genres.length > 0 && { genre: s.genres }),
      ...(s.description && { description: clip(s.description, 500) }),
      ...(vols.find((v) => v.coverUrl)?.coverUrl && { image: new URL(vols.find((v) => v.coverUrl)!.coverUrl!, SITE_URL).toString() }),
      hasPart: vols.slice(0, 200).map((v) => ({
        "@type": "Book",
        name: `${s.title} ${volumeShort(v.number, v.label)}`,
        url: `${SITE_URL}/manga/${v.slug}`,
        position: v.number,
        ...(v.isbn && { isbn: v.isbn }),
      })),
      ...(facts.priced > 0 && facts.cheapest?.price != null && {
        offers: {
          "@type": "AggregateOffer",
          priceCurrency: "TRY",
          lowPrice: (facts.cheapest.price / 100).toFixed(2),
          offerCount: facts.priced,
          availability: "https://schema.org/InStock",
        },
      }),
    },
    faqLd(faq),
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />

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
        {s.genreLinks.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {s.genreLinks.map((g) => (
              <Link key={g.slug} href={`/tur/${g.slug}`} className="mag-badge mag-badge-muted hover:underline">
                {g.name}
              </Link>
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

      {related.length > 0 && (
        <section className="mag-sec border-t-[3px] border-[var(--mag-border)]" aria-labelledby="benzer-seriler">
          <div className="mag-in">
            <div className="mag-hd">
              <h2 id="benzer-seriler">{s.title} sevenlere benzer mangalar</h2>
              <Link href="/kesfet">Daha fazla öneri</Link>
            </div>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {related.map((r) => (
                <li key={r.slug}>
                  <Link href={`/seri/${r.slug}`} prefetch={false} className="glass-card flex h-full flex-col p-3">
                    <span className="line-clamp-2 text-sm font-extrabold">{r.title}</span>
                    <span className="mt-1 text-xs text-muted">
                      {r.publisher} · {r.volumes} cilt
                    </span>
                    {r.minPrice !== null && <span className="mag-price mt-auto pt-2 text-base text-price">{formatPrice(r.minPrice)}&apos;den</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="mag-sec border-t-[3px] border-[var(--mag-border)]" aria-labelledby="sss">
        <div className="mag-in max-w-3xl">
          <div className="mag-hd">
            <h2 id="sss">{s.title} hakkında sık sorulanlar</h2>
          </div>
          <div className="space-y-2">
            {faq.map((item) => (
              <details key={item.q} className="glass-card p-4" open>
                <summary className="cursor-pointer text-sm font-extrabold">
                  <h3 className="inline">{item.q}</h3>
                </summary>
                <p className="mt-2 text-sm leading-relaxed">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
