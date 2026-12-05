import type { Metadata } from "next";
import Link from "next/link";
import { PageBand, PageHero } from "@/components/PageBand";
import { SellWizard } from "@/components/SellWizard";
import { getSeries } from "@/db/queries";
import { requireUser } from "@/lib/auth";
import { seriesVolumesForSell, userShelfForSell } from "@/lib/market";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "İkinci El Manga Sat | Mangastik",
  description: "30 saniyede ikinci el mangalarını yalnızca %5 satıcı komisyonu ve otomatik başlık/açıklama oluşturucu ile satışa koy.",
  robots: { index: false },
};

type Props = { searchParams: Promise<{ seri?: string }> };

export default async function SellPage({ searchParams }: Props) {
  const user = await requireUser("/ikinci-el/sat");
  const sp = await searchParams;
  const shelfPicks = await userShelfForSell(user.id);

  let initialSeries = null;
  let initialVolumes: Awaited<ReturnType<typeof seriesVolumesForSell>> = [];
  if (sp.seri) {
    const s = await getSeries(sp.seri);
    if (s) {
      initialVolumes = await seriesVolumesForSell(s.id);
      const minRetail = initialVolumes.map((v) => v.retailPrice).filter((x): x is number => x !== null).sort((a, b) => a - b)[0] ?? null;
      initialSeries = {
        id: s.id,
        slug: s.slug,
        title: s.title,
        author: s.author,
        publisher: s.publisher,
        coverUrl: initialVolumes[0]?.coverUrl ?? null,
        minRetailPrice: minRetail,
        volumeCount: initialVolumes.length,
      };
    }
  }

  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[
          { label: "Ana sayfa", href: "/" },
          { label: "İkinci El Pazarı", href: "/ikinci-el" },
          { label: "Manga Sat" },
        ]}
        title="30 Saniyede Manga Sat"
        subtitle="Güvenli kargoda satıcı komisyonu yalnızca %5 (tavan 125 TL), elden teslimde %0. Katalogdan seç, ISBN gir veya kitaplığından tek tıkla aktar."
        actions={
          <Link href="/ikinci-el/komisyonlar" className="glass-btn text-xs">
            Ücret hesaplayıcı →
          </Link>
        }
      />

      <PageBand tone="wh">
        <SellWizard shelfPicks={shelfPicks} initialSeries={initialSeries} initialVolumes={initialVolumes} />
      </PageBand>
    </>
  );
}
