import type { Metadata } from "next";
import Link from "next/link";
import { AccountTabs } from "@/components/AccountTabs";
import { Cover } from "@/components/Cover";
import { OfflineFairSync, type FairEntry } from "@/components/OfflineFairSync";
import { requireUser } from "@/lib/auth";
import { myShelf, myShelfStats, myWishlist } from "@/lib/mine";
import { formatPrice, volumeName, volumeShort } from "@/lib/text";

export const metadata: Metadata = { title: "Kitaplığım", robots: { index: false } };

export default async function Page() {
  const user = await requireUser("/kitapligim");
  const [list, stats, wishlist] = await Promise.all([myShelf(user.id), myShelfStats(user.id), myWishlist(user.id)]);
  const prices = list.flatMap((s) => s.missing.flatMap((m) => (m.price === null ? [] : [m.price])));
  const missing = prices.length, cost = prices.reduce((a, b) => a + b, 0);
  const unread = Math.max(0, stats.owned - stats.read);
  const readPct = stats.owned > 0 ? Math.round((stats.read / stats.owned) * 100) : 0;
  const fairItems: FairEntry[] = list.flatMap((s) => s.missing.map((m) => ({
    series: s.title, number: m.number, label: m.label, slug: m.slug, price: m.price, store: m.store,
  })));

  return (
    <>
      <AccountTabs at="/kitapligim" />

      {/* Koleksiyon İstatistik Paneli */}
      <section className="mb-8 border border-line bg-card p-5">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <dt className="text-xs text-muted">Sahip olunan cilt</dt>
            <dd className="font-display text-3xl font-bold">{stats.owned}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Okuma durumu (backlog)</dt>
            <dd className="font-display text-3xl font-bold">{stats.read} <span className="font-sans text-sm font-normal text-muted">({readPct}%)</span></dd>
            {unread > 0 && <p className="text-xs text-muted">{unread} cilt sırada</p>}
          </div>
          <div>
            <dt className="text-xs text-muted">Tahmini raf değeri</dt>
            <dd className="font-display text-3xl font-bold text-price">{formatPrice(stats.marketValue)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">İstek listesi / Eksikler</dt>
            <dd className="font-display text-3xl font-bold">{stats.wishlist} / {missing}</dd>
            {missing > 0 && <p className="text-xs text-muted">Eksik maliyeti {formatPrice(cost)}</p>}
          </div>
        </dl>

        {(stats.publishers.length > 0 || stats.genres.length > 0) && (
          <div className="mt-4 flex flex-wrap gap-x-8 gap-y-2 border-t border-line pt-3 text-xs text-muted">
            {stats.publishers.length > 0 && (
              <p><b className="text-ink">Yayınevlerin:</b> {stats.publishers.map((p) => `${p.name} (${p.count})`).join(", ")}</p>
            )}
            {stats.genres.length > 0 && (
              <p><b className="text-ink">Türlerin:</b> {stats.genres.map((g) => `${g.name} (${g.count})`).join(", ")}</p>
            )}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-3 text-sm">
          <Link href="/tara" className="bg-accent px-3.5 py-1.5 font-semibold text-on-accent hover:opacity-85">Barkod (ISBN) tara</Link>
          <Link href="/takvim?benim=1" className="border border-line px-3 py-1.5 hover:border-accent">Kişisel çıkış takvimi</Link>
          <a href="/api/ben/disa-aktar?format=csv" className="border border-line px-3 py-1.5 hover:border-accent">CSV indir</a>
          <a href="/api/ben/disa-aktar?format=json" className="border border-line px-3 py-1.5 hover:border-accent">JSON indir</a>
          {user.handle && user.shelfPublic ? (
            <Link href={`/raf/${user.handle}`} className="underline underline-offset-4 hover:text-accent">Herkese açık rafım (/raf/{user.handle})</Link>
          ) : (
            <Link href="/hesap" className="text-muted underline underline-offset-4 hover:text-accent">Rafını paylaşılabilir yap →</Link>
          )}
        </div>
        <OfflineFairSync items={fairItems} />
      </section>

      {/* İstek Listesi */}
      {wishlist.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-3 border-b border-line pb-1.5 font-display text-xl font-semibold">İstek listem ({wishlist.length})</h2>
          <ul className="flex gap-3 overflow-x-auto pb-2">
            {wishlist.map((w) => (
              <li key={w.volumeId} className="w-28 shrink-0">
                <Link href={`/manga/${w.slug}`} prefetch={false} className="group block">
                  <div className="relative">
                    <Cover title={w.title} number={w.number} url={w.cover} small sizes="112px" out={w.price === null} />
                    {w.isAllTimeLow && <span className="absolute top-0 left-0 bg-[#00702f] px-1.5 py-0.5 text-[10px] font-bold text-white">Tarihi dip</span>}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-tight font-semibold group-hover:underline">{volumeName(w.title, w.number, w.label)}</p>
                  {w.price !== null ? <p className="text-sm font-semibold text-price">{formatPrice(w.price)}</p> : <p className="text-xs text-muted">Stokta yok</p>}
                  {w.store && <p className="truncate text-xs text-muted">{w.store}</p>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!list.length && <p className="text-muted">Kitaplığın boş. <Link href="/manga" className="text-accent underline">Raflardan</Link> bir seri seç, sende olan ciltleri işaretle ya da <Link href="/tara" className="text-accent underline">barkod tara</Link>.</p>}
      <ul className="space-y-10">
        {list.map((s) => {
          const buy = s.missing.filter((m) => m.price !== null), sum = buy.reduce((n, m) => n + m.price!, 0);
          return (
            <li key={s.id} className="lazy-shelf">
              <div className="mb-3 flex flex-wrap items-baseline gap-x-4 border-b border-line pb-1.5">
                <h2 className="text-xl font-semibold"><Link href={`/seri/${s.slug}`} className="hover:underline">{s.title}</Link></h2>
                <span className="text-sm text-muted">{s.owned} / {s.total} cilt{s.owned > 0 && ` · ${s.readCount} okundu`}{s.favorite && " · favori"}</span>
                {buy.length > 0 && <span className="text-sm">Eksikler {formatPrice(sum)}{buy.length < s.missing.length && `, ${s.missing.length - buy.length} cilt stokta yok`}</span>}
              </div>
              {s.missing.length ? (
                <ul className="flex gap-3 overflow-x-auto pb-2">
                  {s.missing.map((m) => (
                    <li key={m.slug} className="w-24 shrink-0">
                      <Link href={`/manga/${m.slug}`} prefetch={false} className="group block">
                        <Cover title={s.title} number={m.number} url={m.cover} small sizes="96px" out={m.price === null} />
                        <p className="mt-1.5 text-sm leading-tight group-hover:underline">{volumeShort(m.number, m.label)}</p>
                        {m.price !== null && <p className="text-sm font-semibold text-price">{formatPrice(m.price)}</p>}
                        {m.store && <p className="truncate text-xs text-muted">{m.store}</p>}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted">Çıkan bütün ciltler sende.</p>}
            </li>
          );
        })}
      </ul>
    </>
  );
}
