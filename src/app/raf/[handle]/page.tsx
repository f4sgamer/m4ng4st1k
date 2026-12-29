import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { publicUserShelf, shelfCompatibility, shelfInsights } from "@/db/queries";
import { FollowShelfButton } from "@/components/FollowShelfButton";
import { LikeShelfButton } from "@/components/LikeShelfButton";
import { PageBand, PageHero } from "@/components/PageBand";
import { PersonalBookcase } from "@/components/PersonalBookcase";
import { AddableGrid } from "@/components/ShelfAdd";
import { CountUp } from "@/components/ShelfProgress";
import { ShareLinks } from "@/components/ShelfShare";
import { currentUser } from "@/lib/auth";
import { SHOW_SECONDHAND, SITE_URL } from "@/lib/config";
import { MarketGrid } from "@/components/market/MarketCard";
import { listMarketListings } from "@/lib/market";
import { BadgeIcon } from "@/components/BadgeIcon";
import { badgeStates, collectorLevel } from "@/lib/shelf-badges";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const profile = await publicUserShelf((await params).handle);
  if (!profile) return { title: "Raf bulunamadı", robots: { index: false } };
  const name = profile.prefs.title || `@${profile.handle} manga kitaplığı`;
  const description = profile.prefs.bio || `@${profile.handle} koleksiyonunda ${profile.seriesCount} seri, ${profile.totalOwned} cilt bulunuyor. Rafını gez, notlarını oku, takip et.`;
  return {
    title: `${name} (${profile.totalOwned} cilt)`,
    description,
    alternates: { canonical: `/raf/${profile.handle}` },
    openGraph: { title: name, description, type: "profile", url: `/raf/${profile.handle}` },
    twitter: { card: "summary_large_image", title: name, description },
  };
}

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram/i;

export default async function PublicShelfPage({ params }: Props) {
  const user = await currentUser();
  const ua = (await headers()).get("user-agent") ?? "";
  const profile = await publicUserShelf((await params).handle, user?.id, !BOT.test(ua));
  if (!profile) notFound();
  const isOwner = user?.id === profile.userId;
  const [insights, compat, forSale] = await Promise.all([
    shelfInsights(profile.userId),
    user && !isOwner ? shelfCompatibility(user.id, profile.userId) : Promise.resolve(null),
    SHOW_SECONDHAND ? listMarketListings({ sellerId: profile.userId, limit: 4 }) : Promise.resolve({ items: [], total: 0 }),
  ]);
  const level = collectorLevel(insights);
  const unlocked = badgeStates(insights).filter((b) => b.unlocked);
  const url = `${SITE_URL}/raf/${profile.handle}`;
  const name = profile.prefs.title || `@${profile.handle} kitaplığı`;

  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: `@${profile.handle}` }]}
        eyebrow={
          <>
            <span className="mag-badge mag-badge-ink">Kişisel kitaplık</span>
            <span className="mag-badge mag-badge-yl">
              Sv. {level.level} · {level.title}
            </span>
            {profile.views > 0 && <span className="mag-badge mag-badge-muted">{profile.views.toLocaleString("tr-TR")} görüntülenme</span>}
          </>
        }
        title={name}
        subtitle={
          profile.prefs.bio ? (
            <span className="font-serif italic">“{profile.prefs.bio}”</span>
          ) : (
            <>@{profile.handle} rafındaki serileri gez; kitap sırtlarına tıklayarak not defterlerini incele.</>
          )
        }
        actions={
          <>
            <FollowShelfButton
              handle={profile.handle}
              initialFollowing={profile.isFollowing}
              initialCount={profile.followerCount}
              loggedIn={Boolean(user)}
              isOwner={isOwner}
            />
            <LikeShelfButton
              handle={profile.handle}
              initialLiked={profile.isLiked}
              initialCount={profile.likeCount}
              loggedIn={Boolean(user)}
              isOwner={isOwner}
            />
          </>
        }
      >
        <div className="mag-panel p-4 sm:p-5">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            <Stat label="Cilt" value={<CountUp value={profile.totalOwned} />} />
            <Stat label="Seri" value={<CountUp value={profile.seriesCount} />} />
            <Stat label="Tam seri" value={<CountUp value={insights.completeSeries} />} />
            <Stat label="Okunan" value={<CountUp value={profile.totalRead} />} />
            <div>
              <dt className="text-xs font-bold text-muted">Tahmini raf değeri</dt>
              <dd className="mag-price text-2xl text-price">{formatPrice(profile.marketValue)}</dd>
              {profile.topPublisher && <p className="text-[11px] font-semibold text-muted">En çok: {profile.topPublisher}</p>}
            </div>
          </dl>
          {unlocked.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-1.5 border-t border-line pt-3" aria-label="Kazanılan rozetler">
              {unlocked.map((b) => (
                <li key={b.id} title={b.desc} className="inline-flex items-center gap-1 rounded-xl border px-2 py-1 text-[11px] font-extrabold" style={{ borderColor: b.tone }}>
                  <span aria-hidden><BadgeIcon id={b.id} /></span> {b.name}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <span className="text-xs font-extrabold">Bu rafı paylaş:</span>
            <ShareLinks url={url} text={`${name}: ${profile.totalOwned} cilt, ${profile.seriesCount} seri`} compact />
          </div>
        </div>
      </PageHero>

      <PageBand tone="wh" innerClassName="space-y-10">
        {forSale.items.length > 0 && (
          <section className="space-y-3" aria-labelledby="raf-satista">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="raf-satista" className="mag-section-h2">Rafından satışta ({forSale.total})</h2>
              <Link href={`/ikinci-el/satici/${profile.handle}`} className="book-a text-xs">Dükkanın tamamı</Link>
            </div>
            <MarketGrid items={forSale.items} headingLevel="h3" />
          </section>
        )}
        {compat && (
          <section className="prog-card">
            <div className="flex flex-wrap items-center gap-5">
              <div className="compat-ring" style={{ "--p": compat.pct } as React.CSSProperties}>
                <span>%{compat.pct}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-extrabold opacity-70">Raf uyumunuz</p>
                <h2 className="font-display text-xl leading-tight">
                  {compat.pct >= 60 ? "Ruh ikizi raflar" : compat.pct >= 30 ? "Zevkleriniz epey benziyor" : compat.common.length ? "Ortak noktalarınız var" : "Birbirinizden keşfedecek çok şey var"}
                </h2>
                {compat.common.length > 0 ? (
                  <p className="mt-1 text-sm">
                    <b>Ortak serileriniz:</b>{" "}
                    {compat.common.map((c, i) => (
                      <span key={c.slug}>
                        {i > 0 && ", "}
                        <Link href={`/seri/${c.slug}`} className="underline decoration-2 underline-offset-2">
                          {c.title.split(" / ")[0]}
                        </Link>
                      </span>
                    ))}
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-muted">Henüz ortak seriniz yok — aşağıdaki önerilerle başlayabilirsin.</p>
                )}
              </div>
            </div>
            {compat.fromThem.length > 0 && (
              <div className="mt-5 border-t border-line pt-4">
                <h3 className="mb-3 text-sm font-extrabold">@{profile.handle} rafından sana öneriler</h3>
                <AddableGrid loggedIn items={compat.fromThem} />
              </div>
            )}
          </section>
        )}

        <PersonalBookcase
          rows={profile.shelves}
          initialPrefs={profile.prefs}
          title="Raflardaki seriler"
          intro="Bir kitabın sırtına tıklayarak not defterini ve puanını incele · Ne okusam? ile rastgele bir seri keşfet"
          readOnly
          publicHandle={profile.handle}
        />

        {!isOwner && (
          <section className="share-panel text-center">
            <p className="text-[11px] font-extrabold opacity-75">Senin rafın nerede?</p>
            <h2 className="font-display text-2xl leading-tight">Sen de manga kitaplığını kur, @{profile.handle} gibi sergile</h2>
            <p className="mx-auto mt-1 max-w-xl text-sm font-semibold">
              Temalı raflar, vitrin, rozetler, okuma hedefi ve not defteri — hepsi ücretsiz. Rafını paylaş, takipçi kazan, raf uyumunu gör.
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {user ? (
                <Link href="/kitapligim" className="btn-primary text-sm">
                  Kitaplığıma git
                </Link>
              ) : (
                <>
                  <Link href={`/kayit?don=${encodeURIComponent("/kitapligim")}`} className="btn-primary text-sm">
                    Ücretsiz rafımı oluştur
                  </Link>
                  <Link href={`/giris?don=${encodeURIComponent(`/raf/${profile.handle}`)}`} className="glass-btn text-sm">
                    Giriş yap
                  </Link>
                </>
              )}
              <Link href="/kitapligim/takip" className="glass-btn text-sm">
                Diğer rafları keşfet
              </Link>
            </div>
          </section>
        )}
      </PageBand>
    </>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-bold text-muted">{label}</dt>
      <dd className="font-display text-3xl text-ink">{value}</dd>
    </div>
  );
}
