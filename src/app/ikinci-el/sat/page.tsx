import type { Metadata } from "next";
import Link from "next/link";
import { getSeries } from "@/db/queries";
import { SellWizard } from "@/components/SellWizard";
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-muted">
            <Link href="/ikinci-el" className="hover:text-accent2">‹ İkinci El Pazarına dön</Link>
          </p>
          <h1 className="page-title mt-1">30 Saniyede Manga Sat</h1>
          <p className="mt-1 text-sm text-muted">
            Güvenli kargoda satıcı komisyonu yalnızca <b>%5</b> (tavan 125 TL), elden teslimde <b>%0</b>. Katalogdan seç, ISBN gir veya
            kitaplığından tek tıkla aktar.
          </p>
        </div>
        <Link href="/ikinci-el/komisyonlar" className="glass-pill px-4 py-1.5 text-xs font-semibold">
          Ücret hesaplayıcı →
        </Link>
      </div>

      <SellWizard shelfPicks={shelfPicks} initialSeries={initialSeries} initialVolumes={initialVolumes} />
    </div>
  );
}
