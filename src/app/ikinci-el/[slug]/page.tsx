import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSecondhandBySlug } from "@/db/queries";
import { PlatformBadge, platformLabel } from "@/components/PlatformBadge";
import { SITE_URL } from "@/lib/config";
import { formatPrice } from "@/lib/text";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = await getSecondhandBySlug((await params).slug);
  if (!item) return { title: "İlan bulunamadı" };
  const source = platformLabel(item.platform);
  const priceText = item.price !== null ? `${formatPrice(item.price)} · ` : "";
  return {
    title: `${item.title} — İkinci El (${source})`,
    description: `${priceText}${source} ikinci el manga ilanı${item.seriesTitle ? ` (${item.seriesTitle})` : ""}. Fiyatı ve detayları incele, sıfır fiyatlarla kıyasla.`,
    alternates: { canonical: `/ikinci-el/${item.slug}` },
  };
}

/** SEO odaklı, çok hafif ikinci el ilan özet sayfası. */
export default async function SecondhandDetailPage({ params }: Props) {
  const item = await getSecondhandBySlug((await params).slug);
  if (!item) notFound();
  const source = platformLabel(item.platform);

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: item.title,
      ...(item.description && { description: item.description }),
      ...(item.price !== null && {
        offers: {
          "@type": "Offer",
          priceCurrency: "TRY",
          price: (item.price / 100).toFixed(2),
          itemCondition: "https://schema.org/UsedCondition",
          availability: "https://schema.org/InStock",
          url: item.url,
          seller: { "@type": "Organization", name: source },
        },
      }),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Ana sayfa", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "İkinci El", item: `${SITE_URL}/ikinci-el` },
        { "@type": "ListItem", position: 3, name: item.title, item: `${SITE_URL}/ikinci-el/${item.slug}` },
      ],
    },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <nav aria-label="Konum" className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
        <Link href="/" className="hover:text-accent2">Ana sayfa</Link>
        <span>/</span>
        <Link href="/ikinci-el" className="hover:text-accent2">İkinci El</Link>
        {item.unlisted && (
          <>
            <span>/</span>
            <Link href="/ikinci-el?tur=listelenmemis" className="hover:text-accent2">Listelenmemiş İlanlar</Link>
          </>
        )}
      </nav>

      <article className="glass-strong p-6 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <PlatformBadge platform={item.platform} />
          {item.unlisted ? (
            <span className="glass-pill px-2.5 py-0.5 text-[11px] text-muted">Listelenmemiş İlanlar</span>
          ) : (
            <span className="glass-pill px-2.5 py-0.5 text-[11px] text-muted">
              {item.matchSource === "description" ? "Açıklamadan eşleşti" : "Başlıktan eşleşti"}
            </span>
          )}
          {item.city && <span className="text-xs text-muted">· {item.city}</span>}
          {item.condition && <span className="text-xs text-muted">· {item.condition}</span>}
        </div>

        <h1 className="mt-3 font-display text-2xl leading-snug font-bold sm:text-3xl">{item.title}</h1>

        <p className="mt-3 font-mono text-3xl font-bold text-price">
          {item.price !== null ? formatPrice(item.price) : "Fiyat kaynak ilanda"}
        </p>

        {item.description && (
          <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-muted">{item.description}</p>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <a
            href={item.url}
            target="_blank"
            rel="nofollow noopener noreferrer"
            className="btn-primary px-6 py-2.5 text-sm"
          >
            {source} ilanına git ↗
          </a>

          {item.seriesSlug && item.seriesTitle && (
            <Link href={`/seri/${item.seriesSlug}`} className="glass-pill px-4 py-2 text-xs font-semibold">
              {item.seriesTitle} sıfır fiyatlarını gör →
            </Link>
          )}
        </div>
      </article>

      <aside
        role="note"
        className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-ink"
      >
        <strong className="font-semibold text-amber-800 dark:text-amber-300">Uyarı:</strong>{" "}
        Bu ilan {source} üzerinden derlenmiştir. Mangastik ikinci el satışa aracılık etmez; fiyat, stok ve kitap durumu kaynak ilanda değişiklik
        gösterebilir.
      </aside>
    </div>
  );
}
