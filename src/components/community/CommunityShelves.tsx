import Link from "next/link";
import { Cover } from "@/components/Cover";
import { LikeShelfButton } from "@/components/LikeShelfButton";
import { PageBand } from "@/components/PageBand";
import { SHELF_SORTS, type CommunityShelf, type ShelfSort } from "@/lib/community-shelves";

export function CommunityShelves({ items, sort, viewer }: {
  items: CommunityShelf[];
  sort: ShelfSort;
  viewer: { id: string; shelfPublic: boolean } | null;
}) {
  return (
    <PageBand tone="bu" ariaLabelledBy="raflar" innerClassName="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="raflar" className="mag-section-h2 scroll-mt-24">Topluluk rafları</h2>
        {!viewer?.shelfPublic && (
          <Link href={viewer ? "/hesap" : "/kayit?don=%2Fkitapligim"} className="btn-primary text-xs">
            {viewer ? "Rafımı herkese aç" : "Rafımı oluştur"}
          </Link>
        )}
      </div>
      <nav aria-label="Raf sıralaması" className="flex flex-wrap gap-2">
        {SHELF_SORTS.map((s) => (
          <Link key={s.key} href={`/topluluk?raflar=${s.key}#raflar`} scroll={false} aria-current={s.key === sort ? "true" : undefined} className={`glass-btn text-xs ${s.key === sort ? "glass-btn-active" : ""}`}>
            {s.label}
          </Link>
        ))}
      </nav>
      {items.length ? (
        <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((s, i) => (
            <li key={s.userId} className="glass-card flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <Link href={`/raf/${s.handle}`} className="group min-w-0">
                  <span className="block truncate font-display text-lg group-hover:underline">{i + 1}. @{s.handle}</span>
                  <span className="block text-xs font-semibold text-muted">{s.seriesCount} seri · {s.ownedCount} cilt · {s.followerCount} takipçi</span>
                </Link>
                {/* key: sekme değişince güncel sayı yeniden alınsın */}
                <LikeShelfButton key={`${sort}-${s.likeCount}-${s.isLiked}`} handle={s.handle} initialLiked={s.isLiked} initialCount={s.likeCount} loggedIn={Boolean(viewer)} isOwner={viewer?.id === s.userId} />
              </div>
              {s.covers.length > 0 && (
                <Link href={`/raf/${s.handle}`} aria-hidden tabIndex={-1} className="mt-3 grid grid-cols-4 gap-1.5">
                  {s.covers.map((c) => (
                    <span key={c} className="mag-cv"><Cover title={s.handle} url={c} fillContainer small sizes="80px" /></span>
                  ))}
                </Link>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="mag-panel p-4 text-sm">
          {sort === "begenilen" ? "Henüz beğenilen raf yok. Diğer sekmelerden bir rafı gez, ilk beğeniyi sen ver."
            : sort === "takip" ? "Henüz takip edilen raf yok. Bir rafı gez ve ilk takipçisi ol."
              : "Henüz herkese açık raf yok. Rafını açan ilk okur sen ol."}
        </p>
      )}
    </PageBand>
  );
}
