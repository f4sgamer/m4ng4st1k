import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { publicUserShelf } from "@/db/queries";
import { Bookcase } from "@/components/Bookcase";
import { buildShelves, isPhone } from "@/lib/shelf";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const profile = await publicUserShelf((await params).handle);
  if (!profile) return { title: "Raf bulunamadı", robots: { index: false } };
  return {
    title: `@${profile.handle} manga rafı (${profile.totalOwned} cilt)`,
    description: `@${profile.handle} koleksiyonunda ${profile.seriesCount} seri, ${profile.totalOwned} cilt (${profile.totalRead} okundu) bulunuyor.`,
    alternates: { canonical: `/raf/${profile.handle}` },
  };
}

export default async function PublicShelfPage({ params }: Props) {
  const profile = await publicUserShelf((await params).handle);
  if (!profile) notFound();
  const readPct = profile.totalOwned > 0 ? Math.round((profile.totalRead / profile.totalOwned) * 100) : 0;
  const intro = `${profile.seriesCount} seri · ${profile.totalOwned} cilt · ${profile.totalRead} okundu (%${readPct})${profile.topPublisher ? ` · En çok ${profile.topPublisher}` : ""} · Tahmini değer ${formatPrice(profile.marketValue)}`;

  return (
    <Bookcase
      mobile={isPhone(await headers())}
      shelves={buildShelves(profile.shelves)}
      title={`@${profile.handle} rafı`}
      intro={intro}
    />
  );
}
