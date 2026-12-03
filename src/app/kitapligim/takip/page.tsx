import type { Metadata } from "next";
import Link from "next/link";
import { discoverPublicShelves, followedShelves, userFavoriteSeries } from "@/db/queries";
import { AccountTabs } from "@/components/AccountTabs";
import { Cover } from "@/components/Cover";
import { FollowShelfButton } from "@/components/FollowShelfButton";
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
    <div className="space-y-10">
      <div>
        <AccountTabs at="/kitapligim/takip" />
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="page-title">Takip Ettiklerim</h1>
            <p className="mt-1 text-sm text-muted">
              Takip ettiğin kullanıcı kitaplıkları, not defterleri ve favori manga serilerin tek yerde.
            </p>
          </div>
          {user.handle && user.shelfPublic ? (
            <Link href={`/raf/${user.handle}`} className="glass-btn rounded-full px-4 py-1.5 text-xs">
              Kendi herkese açık rafım (/raf/{user.handle}) →
            </Link>
          ) : (
            <Link href="/hesap" className="glass-btn rounded-full px-4 py-1.5 text-xs">
              Kendi rafını paylaşılabilir yap →
            </Link>
          )}
        </div>
      </div>

      {/* Takip Edilen Kitaplıklar */}
      <section>
        <h2 className="mb-3 font-display text-xl font-semibold">Takip ettiğim kitaplıklar ({shelves.length})</h2>
        {!shelves.length ? (
          <div className="glass p-6 text-sm text-muted">
            Henüz başka bir kullanıcının kitaplığını takip etmiyorsun. Aşağıdaki topluluk kitaplıklarına göz atıp beğendiklerini takip edebilirsin.
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shelves.map((s) => (
              <li key={s.userId} className="glass-card flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/raf/${s.handle}`} className="group min-w-0">
                    <p className="truncate font-display text-lg font-bold group-hover:text-accent2">@{s.handle}</p>
                    <p className="text-xs text-muted">{s.seriesCount} seri · {s.ownedCount} cilt</p>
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
                      <div key={i} className="overflow-hidden rounded-lg">
                        <Cover title={s.handle} url={c} small sizes="80px" />
                      </div>
                    ))}
                  </Link>
                )}
                <Link href={`/raf/${s.handle}`} className="book-a mt-3 text-xs">
                  Kitaplığı ve notlarını incele →
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Takip Edilen / Favori Seriler */}
      <section>
        <h2 className="mb-3 font-display text-xl font-semibold">Takip ettiğim seriler ({favSeries.length})</h2>
        {!favSeries.length ? (
          <div className="glass p-6 text-sm text-muted">
            Henüz favori olarak işaretlediğin seri yok. Seri sayfalarından &ldquo;Favorilerime ekle&rdquo; diyerek yeni ciltleri takvimde kolayca izleyebilirsin.
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {favSeries.map((s) => (
              <li key={s.id}>
                <Link href={`/seri/${s.slug}`} className="glass-card group flex h-full flex-col p-2.5">
                  <div className="overflow-hidden rounded-xl">
                    <Cover title={s.title} url={s.coverUrl} small sizes="(max-width: 640px) 45vw, 180px" />
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm font-semibold leading-snug group-hover:text-accent2">{s.title}</p>
                  <p className="text-xs text-muted">{s.publisher} · {s.volumes} cilt</p>
                  {s.minPrice !== null && (
                    <p className="mt-auto pt-1.5 font-mono text-sm font-bold text-price">{formatPrice(s.minPrice)}~</p>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Topluluk Kitaplıklarını Keşfet */}
      {community.length > 0 && (
        <section>
          <h2 className="mb-1 font-display text-xl font-semibold">Topluluk kitaplıklarını keşfet</h2>
          <p className="mb-4 text-xs text-muted">Herkese açık kitaplıkları incele, koleksiyonerlerin not defterlerini gör ve takip et.</p>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {community.map((s) => (
              <li key={s.userId} className="glass-card flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/raf/${s.handle}`} className="group min-w-0">
                    <p className="truncate font-display text-lg font-bold group-hover:text-accent2">@{s.handle}</p>
                    <p className="text-xs text-muted">{s.seriesCount} seri · {s.ownedCount} cilt</p>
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
                      <div key={i} className="overflow-hidden rounded-lg">
                        <Cover title={s.handle} url={c} small sizes="80px" />
                      </div>
                    ))}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
