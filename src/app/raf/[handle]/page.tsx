import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publicUserShelf } from "@/db/queries";
import { FollowShelfButton } from "@/components/FollowShelfButton";
import { PageBand, PageHero } from "@/components/PageBand";
import { PersonalBookcase } from "@/components/PersonalBookcase";
import { currentUser } from "@/lib/auth";
import { buildPersonalShelves } from "@/lib/shelf";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const profile = await publicUserShelf((await params).handle);
  if (!profile) return { title: "Raf bulunamadı", robots: { index: false } };
  return {
    title: `@${profile.handle} manga kitaplığı (${profile.totalOwned} cilt)`,
    description: `@${profile.handle} koleksiyonunda ${profile.seriesCount} seri, ${profile.totalOwned} cilt bulunuyor.`,
    alternates: { canonical: `/raf/${profile.handle}` },
  };
}

export default async function PublicShelfPage({ params }: Props) {
  const user = await currentUser();
  const profile = await publicUserShelf((await params).handle, user?.id);
  if (!profile) notFound();
  const intro = `${profile.seriesCount} seri · ${profile.totalOwned} cilt${profile.topPublisher ? ` · En çok ${profile.topPublisher}` : ""} · Tahmini değer ${formatPrice(profile.marketValue)}`;

  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: `@${profile.handle}` }]}
        eyebrow={<span className="mag-badge mag-badge-ink">Herkese açık kişisel kitaplık</span>}
        title={`@${profile.handle} kitaplığı`}
        subtitle={
          <>
            {intro} — Kitap sırtlarına tıklayarak özel not defterlerini inceleyebilirsin.
          </>
        }
        actions={
          <FollowShelfButton
            handle={profile.handle}
            initialFollowing={profile.isFollowing}
            initialCount={profile.followerCount}
            loggedIn={Boolean(user)}
            isOwner={user?.id === profile.userId}
          />
        }
      />

      <PageBand tone="wh">
        <PersonalBookcase
          shelves={buildPersonalShelves(profile.shelves)}
          title="Raflardaki seriler"
          intro="Bir kitabın sırtına tıklayarak not defterini ve puanını incele"
          readOnly
          publicHandle={profile.handle}
        />
      </PageBand>
    </>
  );
}
