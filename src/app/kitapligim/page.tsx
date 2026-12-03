import type { Metadata } from "next";
import Link from "next/link";
import { userOwnBookcase } from "@/db/queries";
import { AccountTabs } from "@/components/AccountTabs";
import { Cover } from "@/components/Cover";
import { OfflineFairSync, type FairEntry } from "@/components/OfflineFairSync";
import { PersonalBookcase } from "@/components/PersonalBookcase";
import { requireUser } from "@/lib/auth";
import { myShelf, myShelfStats, myWishlist } from "@/lib/mine";
import { buildPersonalShelves } from "@/lib/shelf";
import { formatPrice, volumeName, volumeShort } from "@/lib/text";

export const metadata: Metadata = { title: "Kitaplığım", robots: { index: false } };

export default async function Page() {
  const user = await requireUser("/kitapligim");
  const [list, stats, wishlist, bookcaseRows] = await Promise.all([
    myShelf(user.id),
    myShelfStats(user.id),
    myWishlist(user.id),
    userOwnBookcase(user.id),
  ]);
  const personalShelves = buildPersonalShelves(bookcaseRows);
  const prices = list.flatMap((s) => s.missing.flatMap((m) => (m.price === null ? [] : [m.price])));
  const missing = prices.length;
  const cost = prices.reduce((a, b) => a + b, 0);
  const unread = Math.max(0, stats.owned - stats.read);
  const readPct = stats.owned > 0 ? Math.round((stats.read / stats.owned) * 100) : 0;
  const fairItems: FairEntry[] = list.flatMap((s) =>
    s.missing.map((m) => ({
      series: s.title,
      number: m.number,
      label: m.label,
      slug: m.slug,
      price: m.price,
      store: m.store,
    })),
  );

  return (
    <div className="space-y-10">
      <div>
        <AccountTabs at="/kitapligim" />

        {/* Koleksiyon İstatistik Paneli */}
        <section className="glass p-5 sm:p-6">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <dt className="text-xs text-muted">Sahip olunan cilt</dt>
              <dd className="font-display text-3xl font-bold">{stats.owned}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Okuma durumu</dt>
              <dd className="font-display text-3xl font-bold">
                {stats.read} <span className="font-sans text-sm font-normal text-muted">(%{readPct})</span>
              </dd>
              {unread > 0 && <p className="text-xs text-muted">{unread} cilt sırada</p>}
            </div>
            <div>
              <dt className="text-xs text-muted">Tahmini raf değeri</dt>
              <dd className="font-mono text-2xl font-bold text-price sm:text-3xl">{formatPrice(stats.marketValue)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">İstek / Eksik</dt>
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

          <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-line pt-4 text-sm">
            <Link href="/ikinci-el/sat" className="btn-primary px-4 py-1.5 text-xs">Rafından %0 komisyonla sat</Link>
            <Link href="/tara" className="glass-pill px-3.5 py-1.5 text-xs font-medium">Barkod (ISBN) tara</Link>
            <Link href="/takvim?benim=1" className="glass-pill px-3.5 py-1.5 text-xs font-medium">Kişisel çıkış takvimi</Link>
            <a href="/api/ben/disa-aktar?format=csv" className="glass-pill px-3.5 py-1.5 text-xs font-medium">CSV indir</a>
            <a href="/api/ben/disa-aktar?format=json" className="glass-pill px-3.5 py-1.5 text-xs font-medium">JSON indir</a>
            {user.handle && user.shelfPublic ? (
              <Link href={`/raf/${user.handle}`} className="book-a ml-auto text-xs">
                Paylaşılabilir rafım (/raf/{user.handle}) →
              </Link>
            ) : (
              <Link href="/hesap" className="book-a ml-auto text-xs">
                Rafını paylaşılabilir yap →
              </Link>
            )}
          </div>
          <OfflineFairSync items={fairItems} />
        </section>
      </div>

      {/* Kişisel Yan-Sırtlı Kitaplık & Not Defteri */}
      <section>
        <PersonalBookcase
          shelves={personalShelves}
          title="Özel Kitaplığım"
          intro={
            bookcaseRows.length
              ? `${bookcaseRows.length} seri · Bir kitabın sırtına tıkla, kendi not defterini ve çıkartmalarını düzenle`
              : "Seriler sayfasından sahip olduğun ciltleri işaretlediğinde kitapların burada yan sırtlarıyla dizilir."
          }
        />
      </section>

      {/* İstek Listesi */}
      {wishlist.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-xl font-semibold">İstek listem ({wishlist.length})</h2>
          <ul className="flex gap-3.5 overflow-x-auto pb-2">
            {wishlist.map((w) => (
              <li key={w.volumeId} className="w-32 shrink-0">
                <Link href={`/manga/${w.slug}`} prefetch={false} className="glass-card group flex h-full flex-col p-2">
                  <div className="relative overflow-hidden rounded-xl">
                    <Cover title={w.title} number={w.number} url={w.cover} small sizes="128px" out={w.price === null} />
                    {w.isAllTimeLow && (
                      <span className="absolute top-1.5 left-1.5 rounded-full bg-[#15803d] px-2 py-0.5 text-[10px] font-bold text-white">
                        Tarihi dip
                      </span>
                    )}
                  </div>
                  <p className="mt-2 line-clamp-2 px-0.5 text-xs leading-tight font-semibold group-hover:text-accent2">
                    {volumeName(w.title, w.number, w.label)}
                  </p>
                  <p className="mt-auto px-0.5 pt-1 font-mono text-xs font-bold text-price">
                    {w.price !== null ? formatPrice(w.price) : "Stokta yok"}
                  </p>
                  {w.store && <p className="truncate px-0.5 text-[11px] text-muted">{w.store}</p>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Eksik Ciltler Özeti */}
      {list.length > 0 && (
        <section className="space-y-6">
          <div>
            <h2 className="font-display text-xl font-semibold">Serilerdeki eksik ciltlerin</h2>
            <p className="mt-0.5 text-xs text-muted">Koleksiyonunu tamamlamak için takip ettiğin serilerde eksik kalan ciltler</p>
          </div>
          <ul className="space-y-5">
            {list.map((s) => {
              const buy = s.missing.filter((m) => m.price !== null);
              const sum = buy.reduce((n, m) => n + m.price!, 0);
              return (
                <li key={s.id} className="glass lazy-shelf p-4 sm:p-5">
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex flex-wrap items-baseline gap-x-3">
                      <h3 className="font-display text-lg font-semibold">
                        <Link href={`/seri/${s.slug}`} className="hover:text-accent2">{s.title}</Link>
                      </h3>
                      <span className="text-xs text-muted">
                        {s.owned} / {s.total} cilt{s.owned > 0 && ` · ${s.readCount} okundu`}{s.favorite && " · favori"}
                      </span>
                    </div>
                    {buy.length > 0 && (
                      <span className="font-mono text-xs font-semibold text-accent2">
                        Eksikler {formatPrice(sum)}
                        {buy.length < s.missing.length && ` (+${s.missing.length - buy.length} stoksuz)`}
                      </span>
                    )}
                  </div>
                  {s.missing.length ? (
                    <ul className="flex gap-3 overflow-x-auto pb-1">
                      {s.missing.map((m) => (
                        <li key={m.slug} className="w-24 shrink-0">
                          <Link href={`/manga/${m.slug}`} prefetch={false} className="group block">
                            <div className="overflow-hidden rounded-xl">
                              <Cover title={s.title} number={m.number} url={m.cover} small sizes="96px" out={m.price === null} />
                            </div>
                            <p className="mt-1.5 text-xs font-medium group-hover:text-accent2">{volumeShort(m.number, m.label)}</p>
                            {m.price !== null && <p className="font-mono text-xs font-bold text-price">{formatPrice(m.price)}</p>}
                            {m.store && <p className="truncate text-[11px] text-muted">{m.store}</p>}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-muted">Çıkan bütün ciltler sende.</p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
