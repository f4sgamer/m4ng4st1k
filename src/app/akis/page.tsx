import { BookPlus, MessageCircle, MessagesSquare, Star } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Cover } from "@/components/Cover";
import { FollowShelfButton } from "@/components/FollowShelfButton";
import { Gated, Stars } from "@/components/community/CommunityBits";
import { PageBand, PageHero } from "@/components/PageBand";
import { requireUser } from "@/lib/auth";
import { followFeed, readMap, shelvesLikeMine, type FeedItem } from "@/lib/community";
import { timeAgo } from "@/lib/community-shared";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Takip Akışım", robots: { index: false } };

function what(i: FeedItem) {
  switch (i.kind) {
    case "added":
      return i.count > 1 ? <>rafına <b>{i.seriesTitle}</b> serisinden {i.count} cilt ekledi ({i.fromNo}–{i.toNo})</> : <>rafına <b>{i.seriesTitle} {i.fromNo}. cilt</b> ekledi</>;
    case "review":
      return <><b>{i.seriesTitle} {i.fromNo}. cilt</b> baskısını değerlendirdi</>;
    case "thread":
      return <><b>{i.seriesTitle}</b> hakkında başlık açtı: &ldquo;{i.threadTitle}&rdquo;</>;
    default:
      return <>&ldquo;{i.threadTitle}&rdquo; başlığına yazdı</>;
  }
}

function href(i: FeedItem) {
  if (i.kind === "review" && i.volumeSlug) return `/manga/${i.volumeSlug}#inceleme-${i.refId}`;
  if (i.kind === "thread") return `/tartisma/${i.threadId}`;
  if (i.kind === "post") return `/tartisma/${i.threadId}#yorum-${i.refId}`;
  return i.volumeSlug ? `/manga/${i.volumeSlug}` : `/seri/${i.seriesSlug}`;
}

export default async function FeedPage() {
  const user = await requireUser("/akis");
  const [feed, suggestions] = await Promise.all([followFeed(user.id), shelvesLikeMine(user.id, 6)]);
  const progress = await readMap(user.id, feed.map((f) => f.seriesId));

  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Topluluk", href: "/topluluk" }, { label: "Takip Akışım" }]}
        title="Takip akışım"
        subtitle="Takip ettiğin rafların sahipleri ne ekledi, ne değerlendirdi, ne yazdı. Okumadığın ciltlerin spoiler'ları gizli."
        actions={<Link href="/kitapligim/takip" className="glass-btn text-xs">Takip ettiklerim</Link>}
      />
      <PageBand tone="wh" innerClassName="grid gap-10 lg:grid-cols-[1fr_20rem]">
        <section aria-label="Akış" className="space-y-3">
          {!feed.length ? (
            <div className="mag-panel space-y-2 p-5 text-sm">
              <p className="font-extrabold">Akışın henüz boş.</p>
              <p>Yandaki önerilerden senin serilerini toplayan birkaç rafı takip et; ekledikleri ciltler, yazdıkları değerlendirmeler burada akmaya başlar.</p>
            </div>
          ) : (
            <ol className="space-y-3">
              {feed.map((i, k) => (
                <li key={`${i.kind}-${i.refId ?? k}-${i.at}`} className="glass-card flex gap-3 p-3">
                  {i.coverUrl ? (
                    <Link href={href(i)} className="mag-cv w-12 shrink-0">
                      <Cover title={i.seriesTitle} url={i.coverUrl} fillContainer small sizes="48px" />
                    </Link>
                  ) : (
                    <span aria-hidden className="w-12 shrink-0 pt-1 text-center text-2xl">{i.kind === "thread" ? <MessagesSquare /> : i.kind === "added" ? <BookPlus /> : i.kind === "review" ? <Star /> : <MessageCircle />}</span>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm">
                      <Link href={`/raf/${i.handle}`} className="font-extrabold hover:underline">@{i.handle}</Link> {what(i)}
                    </p>
                    {i.overall !== null && <Stars value={i.overall} />}
                    {i.body && i.kind !== "added" && (
                      <div className="line-clamp-5">
                        <Gated text={i.body} spoilerUpTo={i.spoilerUpTo} readUpTo={progress[i.seriesId] ?? 0} isAuthor={false} />
                      </div>
                    )}
                    <p className="flex flex-wrap gap-3 text-xs text-muted">
                      <span>{timeAgo(i.at)}</span>
                      <Link href={href(i)} className="font-bold hover:underline">{i.kind === "added" ? "Cilde git" : "Yanıtla / oyla"}</Link>
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
        <aside className="space-y-3">
          <h2 className="mag-section-h2">Senin serilerini toplayanlar</h2>
          {!suggestions.length ? (
            <p className="text-sm text-muted">Rafına seri ekledikçe zevkine yakın raflar burada önerilir.</p>
          ) : (
            <ul className="space-y-2">
              {suggestions.map((s) => (
                <li key={s.handle} className="glass-card space-y-2 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/raf/${s.handle}`} className="min-w-0">
                      <span className="block truncate font-extrabold hover:underline">@{s.handle}</span>
                      <span className="block text-xs text-muted">{s.common > 0 ? `${s.common} ortak seri` : `${s.owned} cilt`} · {s.followers} takipçi</span>
                    </Link>
                    <FollowShelfButton handle={s.handle} initialFollowing={false} initialCount={s.followers} loggedIn />
                  </div>
                  {s.sample.length > 0 && <p className="line-clamp-1 text-[11px] text-muted">Ortak: {s.sample.join(", ")}</p>}
                </li>
              ))}
            </ul>
          )}
          <Link href="/kitapligim/takip" className="book-a text-xs">Tüm topluluk rafları</Link>
        </aside>
      </PageBand>
    </>
  );
}
