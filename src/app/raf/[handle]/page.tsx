import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publicUserShelf } from "@/db/queries";
import { FollowShelfButton } from "@/components/FollowShelfButton";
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
    <div className="space-y-5">
      <div className="glass flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6">
        <div>
          <p className="text-xs font-semibold text-accent2">Herkese açık kişisel kitaplık</p>
          <p className="mt-0.5 text-sm text-muted">
            Kitap sırtlarına tıklayarak <b className="text-ink">@{profile.handle}</b> kullanıcısının özel not defterlerini görebilirsin.
          </p>
        </div>
        <FollowShelfButton
          handle={profile.handle}
          initialFollowing={profile.isFollowing}
          initialCount={profile.followerCount}
          loggedIn={Boolean(user)}
          isOwner={user?.id === profile.userId}
        />
      </div>

      <PersonalBookcase
        shelves={buildPersonalShelves(profile.shelves)}
        title={`@${profile.handle} kitaplığı`}
        intro={intro}
        readOnly
        publicHandle={profile.handle}
      />
    </div>
  );
}

