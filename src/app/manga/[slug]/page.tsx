import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSeries, getVolume, seriesVolumes } from "@/db/queries";
import { OpenBook } from "@/components/OpenBook";
import { currentUser } from "@/lib/auth";
import { mineFor } from "@/lib/mine";
import { volumeDetail } from "@/lib/detail";
import { autoSummary } from "@/lib/shelf";
import { formatPrice, volumeName } from "@/lib/text";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const v = await getVolume((await params).slug);
  if (!v) return { title: "Bulunamadı" };
  const name = volumeName(v.seriesTitle, v.number, v.label);
  return {
    title: `${name} en ucuz fiyat`,
    alternates: { canonical: `/manga/${v.slug}` },
    openGraph: { title: `${name} en ucuz fiyat` },
    description: v.price === null
      ? `${name} şu anda takip edilen mağazalarda stokta yok.`
      : `${name} en ucuz ${formatPrice(v.price)} ile ${v.store} mağazasında. ${v.storeCount} mağazanın fiyatını karşılaştır.`,
  };
}

export default async function VolumePage({ params }: Props) {
  const v = await getVolume((await params).slug);
  if (!v) notFound();
  const [s, vols, detail] = await Promise.all([getSeries(v.seriesSlug), seriesVolumes(v.seriesSlug), volumeDetail(v)]);
  if (!s) notFound();
  const user = await currentUser();
  const mine = user && await mineFor(user.id, s.id);
  const inStock = detail.offers.filter((o) => o.inStock);
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Product", name: volumeName(v.seriesTitle, v.number, v.label),
    ...(v.coverUrl && { image: v.coverUrl }), ...(v.isbn && { gtin13: v.isbn }), brand: { "@type": "Brand", name: v.publisher },
    ...(inStock.length && {
      offers: {
        "@type": "AggregateOffer", priceCurrency: "TRY", offerCount: inStock.length,
        lowPrice: (inStock[0].price / 100).toFixed(2), highPrice: (Math.max(...inStock.map((o) => o.price)) / 100).toFixed(2),
      },
    }),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <OpenBook key={s.id} initial={detail} mine={mine}
        series={{
          slug: s.slug, title: s.title, author: s.author, publisher: s.publisher, publisherSlug: s.publisherSlug,
          genres: s.genres, completed: s.status === "completed",
          jpStatus: s.jpStatus, jpVolumes: s.jpVolumes, animeNote: s.animeNote, animeResumeVolume: s.animeResumeVolume,
          summary: autoSummary({ ...s, shelf: s.shelf ?? "", volumes: vols.length }),
        }}
        volumes={vols.map(({ id, slug, number, label, price, coverUrl }) => ({ id, slug, number, label, price, coverUrl }))} />
    </>
  );
}
