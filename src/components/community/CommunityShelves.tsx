import { Eye, Users } from "lucide-react";
import Link from "next/link";
import { Cover } from "@/components/Cover";
import { LikeShelfButton } from "@/components/LikeShelfButton";
import { PageBand } from "@/components/PageBand";
import { Avatar } from "@/components/community/Avatar";
import { SHELF_SORTS, type CommunityShelf, type ShelfSort } from "@/lib/community-shelves";
import { SHELF_THEMES } from "@/lib/shelf-prefs";

export function CommunityShelves({ items, sort, viewer }: {
  items: CommunityShelf[];
  sort: ShelfSort;
  viewer: { id: string; shelfPublic: boolean; handle: string | null } | null;
}) {
  return (
    <PageBand tone="bu" ariaLabelledBy="raflar" innerClassName="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="raflar" className="mag-section-h2 scroll-mt-24">Topluluk rafları</h2>
          <p className="mt-1 text-xs font-semibold text-muted">
            Okurların herkese açık manga kitaplıkları — beğeni, takip ve güncel eklemelere göre keşfet.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {viewer?.shelfPublic && viewer.handle ? (
            <Link href={`/raf/${viewer.handle}`} className="glass-btn text-xs">
              Kendi rafım
            </Link>
          ) : (
            <Link href={viewer ? "/hesap" : "/kayit?don=%2Fkitapligim"} className="btn-primary text-xs">
              {viewer ? "Rafımı herkese aç" : "Rafımı oluştur"}
            </Link>
          )}
          {viewer && (
            <Link href="/kitapligim/takip" className="glass-btn text-xs">
              Takip ettiklerim
            </Link>
          )}
        </div>
      </div>

      <nav aria-label="Raf sıralaması" className="flex flex-wrap gap-2">
        {SHELF_SORTS.map((s) => (
          <Link
            key={s.key}
            href={`/topluluk?raflar=${s.key}#raflar`}
            scroll={false}
            aria-current={s.key === sort ? "true" : undefined}
            className={`glass-btn text-xs ${s.key === sort ? "glass-btn-active" : ""}`}
          >
            {s.label}
          </Link>
        ))}
      </nav>

      {items.length ? (
        <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((s, i) => {
            const swatch = SHELF_THEMES[s.theme]?.swatch;
            return (
              <li
                key={s.userId}
                className="glass-card relative flex flex-col overflow-hidden p-4"
                style={swatch ? { borderTopWidth: "3px", borderTopColor: swatch[0] } : undefined}
              >
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/raf/${s.handle}`} className="group flex min-w-0 items-center gap-2.5">
                    <Avatar handle={s.handle} size="sm" />
                    <span className="min-w-0">
                      <span className="block truncate font-display text-lg leading-tight group-hover:underline">
                        {i + 1}. @{s.handle}
                      </span>
                      {s.title && (
                        <span className="block truncate text-xs font-bold text-muted">{s.title}</span>
                      )}
                    </span>
                  </Link>
                  {/* key: sekme değişince güncel sayı yeniden alınsın */}
                  <LikeShelfButton
                    key={`${sort}-${s.likeCount}-${s.isLiked}`}
                    handle={s.handle}
                    initialLiked={s.isLiked}
                    initialCount={s.likeCount}
                    loggedIn={Boolean(viewer)}
                    isOwner={viewer?.id === s.userId}
                  />
                </div>

                {s.bio && (
                  <p className="mt-2 line-clamp-1 font-serif text-xs italic text-muted">
                    “{s.bio}”
                  </p>
                )}

                {s.covers.length > 0 && (
                  <Link href={`/raf/${s.handle}`} aria-hidden tabIndex={-1} className="mt-3 grid grid-cols-4 gap-1.5">
                    {s.covers.map((c) => (
                      <span key={c} className="mag-cv">
                        <Cover title={s.handle} url={c} fillContainer small sizes="80px" />
                      </span>
                    ))}
                  </Link>
                )}

                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3 text-[11px] font-semibold text-muted">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>{s.seriesCount} seri · {s.ownedCount} cilt</span>
                    <span className="inline-flex items-center gap-0.5" title="Takipçi">
                      <Users size={12} aria-hidden /> {s.followerCount} takipçi
                    </span>
                    {s.views > 0 && (
                      <span className="inline-flex items-center gap-0.5" title="Görüntülenme">
                        <Eye size={12} aria-hidden /> {s.views.toLocaleString("tr-TR")}
                      </span>
                    )}
                  </span>
                  <Link href={`/raf/${s.handle}`} className="book-a shrink-0 text-[11px]">
                    Rafı gez →
                  </Link>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="mag-panel p-4 text-sm">
          {sort === "begenilen"
            ? "Henüz beğenilen raf yok. Diğer sekmelerden bir rafı gez, ilk beğeniyi sen ver."
            : sort === "takip"
              ? "Henüz takip edilen raf yok. Bir rafı gez ve ilk takipçisi ol."
              : sort === "gezilen"
                ? "Henüz gezilen raf yok. Bir okurun rafını ziyaret edip inceleyebilirsin."
                : "Henüz herkese açık raf yok. Rafını açan ilk okur sen ol."}
        </p>
      )}
    </PageBand>
  );
}
