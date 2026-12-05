import type { Metadata } from "next";
import Link from "next/link";
import { userOwnBookcase } from "@/db/queries";
import { AccountTabs } from "@/components/AccountTabs";
import { Cover } from "@/components/Cover";
import { OfflineFairSync, type FairEntry } from "@/components/OfflineFairSync";
import { PageBand, PageHero } from "@/components/PageBand";
import { PersonalBookcase } from "@/components/PersonalBookcase";
import { requireUser } from "@/lib/auth";
import { SHOW_SECONDHAND } from "@/lib/config";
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
    <>
      <PageHero
        tone="yl"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Kitaplığım" }]}
        title="Kitaplığım"
        subtitle={
          bookcaseRows.length
            ? `${bookcaseRows.length} seri · ${stats.owned} cilt rafında · Bir kitabın sırtına tıklayarak not defterini açabilirsin.`
            : "Ürün sayfalarından 'Kitaplığıma ekle' dediğinde kitapların burada yan sırtlarıyla dizilir."
        }
        actions={
          user.handle && user.shelfPublic ? (
            <Link href={`/raf/${user.handle}`} className="btn-primary text-xs">
              Paylaşılabilir rafım (/raf/{user.handle}) →
            </Link>
          ) : (
            <Link href="/hesap" className="btn-primary text-xs">
              Rafını paylaşılabilir yap →
            </Link>
          )
        }
      >
        <AccountTabs at="/kitapligim" />

        {/* Koleksiyon İstatistik Kutusu */}
        <div className="mag-panel p-4 sm:p-5">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <dt className="text-xs font-bold text-muted">Kitaplığındaki cilt</dt>
              <dd className="font-display text-3xl text-ink">{stats.owned}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-muted">Seri sayısı</dt>
              <dd className="font-display text-3xl text-ink">{bookcaseRows.length}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-muted">Tahmini raf değeri</dt>
              <dd className="mag-price text-2xl text-price sm:text-3xl">{formatPrice(stats.marketValue)}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-muted">İstek / Eksik</dt>
              <dd className="font-display text-3xl text-ink">{stats.wishlist} / {missing}</dd>
              {missing > 0 && <p className="text-xs font-semibold text-muted">Eksik: {formatPrice(cost)}</p>}
            </div>
          </dl>

          {(stats.publishers.length > 0 || stats.genres.length > 0) && (
            <div className="mt-4 flex flex-wrap gap-x-8 gap-y-1.5 border-t-2 border-line pt-3 text-xs text-muted">
              {stats.publishers.length > 0 && (
                <p><b className="font-extrabold text-ink">Yayınevlerin:</b> {stats.publishers.map((p) => `${p.name} (${p.count})`).join(", ")}</p>
              )}
              {stats.genres.length > 0 && (
                <p><b className="font-extrabold text-ink">Türlerin:</b> {stats.genres.map((g) => `${g.name} (${g.count})`).join(", ")}</p>
              )}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t-2 border-line pt-4 text-xs">
            {SHOW_SECONDHAND && (
              <Link href="/ikinci-el/sat" className="btn-primary text-xs">Rafından manga sat</Link>
            )}
            <Link href="/tara" className="glass-btn text-xs">Barkod (ISBN) tara</Link>
            <Link href="/takvim?benim=1" className="glass-btn text-xs">Kişisel çıkış takvimi</Link>
            <Link href="/kitapligim/takip" className="glass-btn text-xs">Takip ettiklerim</Link>
            <a href="/api/ben/disa-aktar?format=csv" className="glass-btn text-xs">CSV indir</a>
            <a href="/api/ben/disa-aktar?format=json" className="glass-btn text-xs">JSON indir</a>
          </div>

          <OfflineFairSync items={fairItems} />
        </div>
      </PageHero>

      <PageBand tone="wh" innerClassName="space-y-10">
        {/* Kişisel Yan-Sırtlı Kitaplık & Not Defteri */}
        <section>
          <PersonalBookcase
            shelves={personalShelves}
            title="Özel Kitaplığım"
            intro={
              bookcaseRows.length
                ? `${bookcaseRows.length} seri · Bir kitabın sırtına tıkla, kendi not defterini ve çıkartmalarını düzenle`
                : "Ürün sayfalarından 'Kitaplığıma ekle' dediğinde kitapların burada yan sırtlarıyla dizilir."
            }
          />
        </section>

        {/* İstek Listesi */}
        {wishlist.length > 0 && (
          <section>
            <h2 className="mag-section-h2 mb-4">İstek listem ({wishlist.length})</h2>
            <ul className="no-scrollbar flex gap-4 overflow-x-auto pb-2">
              {wishlist.map((w) => (
                <li key={w.volumeId} className="w-36 shrink-0">
                  <Link href={`/manga/${w.slug}`} prefetch={false} className="mag-it group h-full">
                    <div className="mag-cv">
                      <Cover title={w.title} number={w.number} url={w.cover} fillContainer small sizes="144px" out={w.price === null} />
                      {w.isAllTimeLow && (
                        <span className="mag-badge mag-badge-drop absolute top-0 right-0 z-10 border-0">
                          İndirimde
                        </span>
                      )}
                    </div>
                    <h3 className="line-clamp-2 text-xs">{volumeName(w.title, w.number, w.label)}</h3>
                    <span className="mag-pr text-lg">
                      {w.price !== null ? formatPrice(w.price) : "Stokta yok"}
                    </span>
                    {w.store && <span className="mag-sm truncate text-[11px]">{w.store}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Eksik Ciltler Özeti */}
        {list.length > 0 && (
          <section className="space-y-5">
            <div>
              <h2 className="mag-section-h2">Serilerdeki eksik ciltlerin</h2>
              <p className="mt-0.5 text-xs text-muted">Koleksiyonunu tamamlamak için takip ettiğin serilerde eksik kalan ciltler</p>
            </div>
            <ul className="space-y-5">
              {list.map((s) => {
                const buy = s.missing.filter((m) => m.price !== null);
                const sum = buy.reduce((n, m) => n + m.price!, 0);
                return (
                  <li key={s.id} className="mag-panel lazy-shelf p-4 sm:p-5">
                    <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-line pb-2.5">
                      <div className="flex flex-wrap items-baseline gap-x-3">
                        <h3 className="font-display text-lg">
                          <Link href={`/seri/${s.slug}`} className="hover:underline">{s.title}</Link>
                        </h3>
                        <span className="text-xs font-bold text-muted">
                          {s.owned} / {s.total} cilt{s.favorite && " · favori"}
                        </span>
                      </div>
                      {buy.length > 0 && (
                        <span className="mag-price text-base text-accent2">
                          Eksikler {formatPrice(sum)}
                          {buy.length < s.missing.length && (
                            <span className="ml-1 font-sans text-xs font-bold text-muted">
                              (+{s.missing.length - buy.length} stoksuz)
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                    {s.missing.length ? (
                      <ul className="no-scrollbar flex gap-3.5 overflow-x-auto pb-1">
                        {s.missing.map((m) => (
                          <li key={m.slug} className="w-26 shrink-0">
                            <Link href={`/manga/${m.slug}`} prefetch={false} className="mag-it group">
                              <div className="mag-cv !border-2">
                                <Cover title={s.title} number={m.number} url={m.cover} fillContainer small sizes="104px" out={m.price === null} />
                              </div>
                              <h3 className="!mt-1.5 text-xs">{volumeShort(m.number, m.label)}</h3>
                              {m.price !== null && <span className="mag-pr !text-base">{formatPrice(m.price)}</span>}
                              {m.store && <span className="mag-sm truncate text-[11px]">{m.store}</span>}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs font-semibold text-muted">Çıkan bütün ciltler sende.</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </PageBand>
    </>
  );
}
