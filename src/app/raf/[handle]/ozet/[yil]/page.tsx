import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBand, PageHero } from "@/components/PageBand";
import { YearSummaryView } from "@/components/YearSummaryView";
import { currentUser } from "@/lib/auth";
import { SITE_URL } from "@/lib/config";
import { yearPersona } from "@/lib/year-summary";
import { publicYear } from "./data";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ handle: string; yil: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle, yil } = await params;
  const d = await publicYear(handle, yil);
  if (!d) return { title: "Özet bulunamadı", robots: { index: false } };
  const p = yearPersona(d.summary);
  const title = `@${d.handle} ${d.summary.year} manga yılı: ${p.title}`;
  const description = `${d.summary.added} cilt, ${d.summary.series} seri, ${d.summary.newSeries} yeni seri. ${p.line}`;
  return {
    title,
    description,
    alternates: { canonical: `/raf/${d.handle}/ozet/${d.summary.year}` },
    openGraph: { title, description, type: "profile", url: `/raf/${d.handle}/ozet/${d.summary.year}` },
    twitter: { card: "summary_large_image", title, description },
    robots: { index: false, follow: true },
  };
}

export default async function PublicYearPage({ params }: Props) {
  const { handle, yil } = await params;
  const [d, user] = await Promise.all([publicYear(handle, yil), currentUser()]);
  if (!d) notFound();
  const owner = user?.id === d.userId;
  const url = `${SITE_URL}/raf/${d.handle}/ozet/${d.summary.year}`;
  return (
    <>
      <PageHero
        tone="pk"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: `@${d.handle}`, href: `/raf/${d.handle}` }, { label: `${d.summary.year} Özeti` }]}
        eyebrow={<span className="mag-badge mag-badge-ink">Mangastik Yıllık Özet</span>}
        title={`@${d.handle} — ${d.summary.year} manga yılı`}
      />
      <PageBand tone="wh">
        <YearSummaryView
          s={d.summary}
          handle={d.handle}
          owner={owner}
          shareUrl={url}
          storyHref={`/raf/${d.handle}/ozet/${d.summary.year}/hikaye`}
          years={[]}
          yearHref={(y) => `/raf/${d.handle}/ozet/${y}`}
        />
      </PageBand>
    </>
  );
}
