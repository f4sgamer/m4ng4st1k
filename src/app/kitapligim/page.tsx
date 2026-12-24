import type { Metadata } from "next";
import Link from "next/link";
import { shelfInsights, shelfSuggestions, userOwnBookcase, userShelfPrefs } from "@/db/queries";
import { AccountTabs } from "@/components/AccountTabs";
import { OfflineFairSync, type FairEntry } from "@/components/OfflineFairSync";
import { PageBand, PageHero } from "@/components/PageBand";
import { PersonalBookcase } from "@/components/PersonalBookcase";
import { BadgeCelebration, CountUp, ShelfProgress } from "@/components/ShelfProgress";
import { ShelfShare, type CardData } from "@/components/ShelfShare";
import { ContinueReading } from "@/components/library/ContinueReading";
import { LibraryTabs, type LibrarySection } from "@/components/library/LibraryTabs";
import { MissingList } from "@/components/library/MissingList";
import { WishList } from "@/components/library/WishList";
import { requireUser } from "@/lib/auth";
import { SHOW_SECONDHAND, SITE_URL } from "@/lib/config";
import { myShelf, myShelfStats, myWishlist, nextReads } from "@/lib/mine";
import { badgeStates, collectorLevel } from "@/lib/shelf-badges";
import { formatPrice } from "@/lib/text";

export const metadata: Metadata = { title: "Kitaplığım", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ bolum?: string | string[] }> }) {
  const { bolum } = await searchParams;
  const user = await requireUser("/kitapligim");
  const [list, stats, wishlist, bookcaseRows, insights, { prefs, views }, suggestions, reads] = await Promise.all([
    myShelf(user.id),
    myShelfStats(user.id),
    myWishlist(user.id),
    userOwnBookcase(user.id),
    shelfInsights(user.id),
    userShelfPrefs(user.id),
    shelfSuggestions(user.id, 8),
    nextReads(user.id, 8),
  ]);
  const level = collectorLevel(insights);
  const isPublic = Boolean(user.handle && user.shelfPublic);
  const shareUrl = isPublic ? `${SITE_URL}/raf/${user.handle}` : SITE_URL;
  const card: CardData = {
    heading: prefs.title || (user.handle ? `@${user.handle} kitaplığı` : "Manga kitaplığım"),
    handle: isPublic ? user.handle : null,
    owned: insights.owned,
    series: insights.series,
    complete: insights.completeSeries,
    level: level.level,
    levelTitle: level.title,
    badges: badgeStates(insights).filter((b) => b.unlocked).length,
    theme: prefs.theme,
    books: bookcaseRows.map((r) => ({ title: r.title, tone: r.tone, volumes: r.volumes })),
  };
  const missing = list.flatMap((s) => s.missing);
  const cost = missing.reduce((a, m) => a + (m.price ?? 0), 0);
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

  const sections: LibrarySection[] = [
    {
      id: "raf",
      label: "Rafım",
      content: (
        <div className="space-y-10">
          <ContinueReading items={reads} />
          <PersonalBookcase rows={bookcaseRows} initialPrefs={prefs} editable suggestions={suggestions} title="Rafım" />
        </div>
      ),
    },
    {
      id: "eksik",
      label: "Eksikler",
      count: missing.length,
      content: (
        <>
          <MissingList list={list} />
          <OfflineFairSync items={fairItems} />
        </>
      ),
    },
    { id: "istek", label: "İstek listem", count: wishlist.length, content: <WishList items={wishlist} /> },
    {
      id: "istatistik",
      label: "İstatistikler",
      content: (
        <div className="space-y-4">
          <ShelfProgress insights={insights} goal={prefs.goal} shareUrl={shareUrl} canAdd />
          {(stats.publishers.length > 0 || stats.genres.length > 0) && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Breakdown title="Yayınevlerin" items={stats.publishers} total={stats.owned} />
              <Breakdown title="Türlerin" items={stats.genres} total={stats.owned} />
            </div>
          )}
          <Link href="/kitapligim/ozet" className="btn-primary text-sm">{new Date().getUTCFullYear()} özetini aç</Link>
        </div>
      ),
    },
    {
      id: "paylas",
      label: "Paylaş",
      content: (
        <div className="space-y-6">
          <ShelfShare handle={user.handle} isPublic={isPublic} views={views} followers={insights.followers} siteUrl={SITE_URL} card={card} />
          <div className="flex flex-wrap items-center gap-2">
            <p className="mr-2 text-sm font-semibold text-muted">Kitaplığının yedeğini al</p>
            <a href="/api/ben/disa-aktar?format=csv" className="glass-btn text-sm">CSV indir</a>
            <a href="/api/ben/disa-aktar?format=json" className="glass-btn text-sm">JSON indir</a>
          </div>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Kitaplığım" }]}
        eyebrow={<span className="mag-badge mag-badge-ink">Sv. {level.level} · {level.title}</span>}
        title={prefs.title || "Kitaplığım"}
        subtitle={bookcaseRows.length ? undefined : "İlk serini ekle; okuduklarını, eksiklerini ve istek listeni buradan yönet."}
        actions={
          <>
            <Link href="/tara" className="glass-btn text-sm">Barkod tara</Link>
            <Link href="/takvim?benim=1" className="glass-btn text-sm">Çıkış takvimim</Link>
            {SHOW_SECONDHAND && <Link href="/ikinci-el/sat" className="glass-btn text-sm">Rafından sat</Link>}
            {isPublic && <Link href={`/raf/${user.handle}`} className="glass-btn text-sm">Herkese açık rafım</Link>}
          </>
        }
      >
        <AccountTabs at="/kitapligim" />
        <dl className="lib-stats">
          <div>
            <dt>Cilt</dt>
            <dd><CountUp value={stats.owned} /></dd>
          </div>
          <div>
            <dt>Okunan</dt>
            <dd><CountUp value={insights.read} /></dd>
          </div>
          <div>
            <dt>Raf değeri</dt>
            <dd>{formatPrice(stats.marketValue)}</dd>
          </div>
          <div>
            <dt>Eksiklerin</dt>
            <dd>{cost > 0 ? formatPrice(cost) : missing.length}</dd>
          </div>
        </dl>
      </PageHero>

      <PageBand tone="wh" className="!pt-0 sm:!pt-2">
        <LibraryTabs sections={sections} initial={typeof bolum === "string" ? bolum : undefined} />
      </PageBand>
      <BadgeCelebration insights={insights} shareUrl={shareUrl} />
    </>
  );
}

function Breakdown({ title, items, total }: { title: string; items: { name: string; count: number }[]; total: number }) {
  if (!items.length) return null;
  return (
    <section className="prog-card">
      <h3 className="text-sm font-extrabold">{title}</h3>
      <ul className="mt-3 space-y-2.5">
        {items.map((x) => (
          <li key={x.name}>
            <p className="flex justify-between text-sm font-semibold"><span>{x.name}</span><span className="text-muted">{x.count} cilt</span></p>
            <div className="read-bar read-bar-own mt-1"><i style={{ transform: `scaleX(${Math.min(1, x.count / Math.max(1, total))})` }} /></div>
          </li>
        ))}
      </ul>
    </section>
  );
}
