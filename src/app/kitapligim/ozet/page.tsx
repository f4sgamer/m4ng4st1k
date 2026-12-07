import type { Metadata } from "next";
import { AccountTabs } from "@/components/AccountTabs";
import { PageBand, PageHero } from "@/components/PageBand";
import { YearSummaryView } from "@/components/YearSummaryView";
import { requireUser } from "@/lib/auth";
import { SITE_URL } from "@/lib/config";
import { activeYears, cleanYear, yearSummary } from "@/lib/year-summary";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Yıllık Özetim", robots: { index: false } };

type Props = { searchParams: Promise<{ yil?: string }> };

export default async function MyYearPage({ searchParams }: Props) {
  const user = await requireUser("/kitapligim/ozet");
  const year = cleanYear((await searchParams).yil);
  const [s, years] = await Promise.all([yearSummary(user.id, year), activeYears(user.id)]);
  const pub = user.handle && user.shelfPublic ? `${SITE_URL}/raf/${user.handle}/ozet/${year}` : null;

  return (
    <>
      <PageHero
        tone="pk"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Kitaplığım", href: "/kitapligim" }, { label: `${year} Özeti` }]}
        eyebrow={<span className="mag-badge mag-badge-ink">Mangastik Yıllık Özet</span>}
        title={`${year} manga yılın`}
        subtitle="Bu yıl rafına eklediğin ciltlerden çıkardığımız özet. Hikâye görselini indirip paylaşabilirsin."
      >
        <AccountTabs at="/kitapligim" />
      </PageHero>
      <PageBand tone="wh">
        <YearSummaryView
          s={s}
          handle={user.handle}
          owner
          shareUrl={pub}
          storyHref={`/kitapligim/ozet/hikaye?yil=${year}`}
          years={years}
          yearHref={(y) => `/kitapligim/ozet?yil=${y}`}
        />
      </PageBand>
    </>
  );
}
