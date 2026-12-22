import type { Metadata } from "next";
import Link from "next/link";
import { discoverPublicShelves, followedShelves, userFavoriteSeries } from "@/db/queries";
import { AccountTabs } from "@/components/AccountTabs";
import { Cover } from "@/components/Cover";
import { FollowShelfButton } from "@/components/FollowShelfButton";
import { PageBand, PageHero } from "@/components/PageBand";
import { requireUser } from "@/lib/auth";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Takip Ettiklerim", robots: { index: false } };

export default async function FollowingPage() {
  const user = await requireUser("/kitapligim/takip");
  const [shelves, favSeries, community] = await Promise.all([
    followedShelves(user.id),
    userFavoriteSeries(user.id),
    discoverPublicShelves(user.id, 12),
  ]);

  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[
          { label: "Ana sayfa", href: "/" },
          { label: "Kitaplığım", href: "/kitapligim" },
          { label: "Takip Ettiklerim" },
        ]}
        title="Takip Ettiklerim"
        subtitle="Takip ettiğin kullanıcı kitaplıkları, not defterleri ve favori manga serilerin tek yerde."
        actions={
          user.handle && user.shelfPublic ? (
            <Link href={`/raf/${user.handle}`} className="btn-primary text-xs">
              Herkese açık rafım (/raf/{user.handle})
            </Link>
          ) : (
            <Link href="/hesap" className="btn-primary text-xs">
              Rafını paylaşılabilir yap
            </Link>
          )
        }
      >
        <AccountTabs at="/kitapligim/takip" />
      </PageHero>

      <PageBand tone="wh" innerClassName="space-y-10">
        {/* Takip Edilen Kitaplıklar */}
        <section>
          <h2 className="mag-section-h2 mb-4">Takip ettiğim kitaplıklar ({shelves.length})</h2>
          {!shelves.length ? (
            <div className="mag-panel p-6 text-sm text-muted">
              Henüz başka bir kullanıcının kitaplığını takip etmiyorsun. Aşağıdaki topluluk kitaplıklarına göz atıp beğendiklerini takip edebilirsin.
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {shelves.map((s) => (
                <li key={s.userId} className="glass-card flex flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/raf/${s.handle}`} className="group min-w-0">
                      <p className="truncate font-display text-lg group-hover:underline">@{s.handle}</p>
                      <p className="text-xs font-semibold text-muted">{s.seriesCount} seri · {s.ownedCount} cilt</p>
                    </Link>
                    <FollowShelfButton
                      handle={s.handle}
                      initialFollowing
                      initialCount={s.followerCount}
                      loggedIn
                    />
                  </div>
                  {s.covers.length > 0 && (
                    <Link href={`/raf/${s.handle}`} className="mt-3 grid grid-cols-4 gap-1.5">
                      {s.covers.slice(0, 4).map((c, i) => (
                        <div key={i} className="mag-cv">
                          <Cover title={s.handle} url={c} fillContainer small sizes="80px" />
                        </div>
                      ))}
                    </Link>
                  )}
                  <Link href={`/raf/${s.handle}`} className="book-a mt-3 text-xs">
                    Kitaplığı ve notlarını incele
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Takip Edilen / Favori Seriler */}
        <section>
          <h2 className="mag-section-h2 mb-4">Takip ettiğim seriler ({favSeries.length})</h2>
          {!favSeries.length ? (
            <div className="mag-panel p-6 text-sm text-muted">
              Henüz favori olarak işaretlediğin seri yok. Seri sayfalarından &ldquo;Seriyi takip et&rdquo; diyerek yeni ciltleri takvimde kolayca izleyebilirsin.
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {favSeries.map((s) => (
                <li key={s.id}>
                  <Link href={`/seri/${s.slug}`} className="mag-it group h-full">
                    <div className="mag-cv">
                      <Cover title={s.title} url={s.coverUrl} fillContainer small sizes="(max-width: 640px) 46vw, 180px" />
                    </div>
                    <h3 className="line-clamp-2">{s.title}</h3>
                    <span className="mag-sm truncate">{s.publisher} · {s.volumes} cilt</span>
                    {s.minPrice !== null && (
                      <span className="mag-pr text-lg">{formatPrice(s.minPrice)} <small className="mag-sm font-sans">ve üstü</small></span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </PageBand>

      {/* Topluluk Kitaplıklarını Keşfet — Yeşil kâğıt bandı */}
      {community.length > 0 && (
        <PageBand tone="gn" innerClassName="space-y-4">
          <div>
            <h2 className="mag-section-h2">Topluluk kitaplıklarını keşfet</h2>
            <p className="mag-sm mt-1">Herkese açık kitaplıkları incele, koleksiyonerlerin not defterlerini gör ve takip et.</p>
          </div>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {community.map((s) => (
              <li key={s.userId} className="glass-card flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/raf/${s.handle}`} className="group min-w-0">
                    <p className="truncate font-display text-lg group-hover:underline">@{s.handle}</p>
                    <p className="text-xs font-semibold text-muted">{s.seriesCount} seri · {s.ownedCount} cilt</p>
                  </Link>
                  <FollowShelfButton
                    handle={s.handle}
                    initialFollowing={s.isFollowing}
                    initialCount={s.followerCount}
                    loggedIn
                  />
                </div>
                {s.covers.length > 0 && (
                  <Link href={`/raf/${s.handle}`} className="mt-3 grid grid-cols-4 gap-1.5">
                    {s.covers.slice(0, 4).map((c, i) => (
                      <div key={i} className="mag-cv">
                        <Cover title={s.handle} url={c} fillContainer small sizes="80px" />
                      </div>
                    ))}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </PageBand>
      )}
    </>
  );
}
