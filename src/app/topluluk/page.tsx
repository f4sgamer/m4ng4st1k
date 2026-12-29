import type { Metadata } from "next";
import Link from "next/link";
import { shelfInsights } from "@/db/queries";
import { Cover } from "@/components/Cover";
import { Gated, Stars, ThreadList, UserTag } from "@/components/community/CommunityBits";
import { CommunityShelves } from "@/components/community/CommunityShelves";
import { PageBand, PageHero } from "@/components/PageBand";
import { currentUser } from "@/lib/auth";
import { roomList } from "@/lib/chat";
import { clubThread, readMap, recentReviews, recentThreads, topContributors } from "@/lib/community";
import { communityShelves, parseShelfSort } from "@/lib/community-shelves";
import { timeAgo } from "@/lib/community-shared";
import { pageMeta } from "@/lib/seo";
import { BadgeIcon } from "@/components/BadgeIcon";
import { RoomIcon } from "@/components/chat/RoomIcon";
import { badgeStates } from "@/lib/shelf-badges";
import { volumeName } from "@/lib/text";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMeta({
  title: "Manga Topluluğu — Türkçe Baskı Yorumları ve Tartışmalar",
  description: "Türkçe manga okurlarının baskı ve çeviri değerlendirmeleri, yeni cilt çıkış günü tartışmaları, Ayın Serisi ortak okuması ve cilt sahiplerine sorular.",
  ogTitle: "Manga Topluluğu",
  path: "/topluluk",
  keywords: ["manga forum", "manga tartışma", "türkçe manga yorum", "manga çeviri kalitesi", "manga topluluğu"],
});

const COMMUNITY_BADGES = ["ilk-inceleme", "baski-uzmani", "cok-yardimci", "sohbet", "kurucu"];

export default async function CommunityPage({ searchParams }: { searchParams: Promise<{ raflar?: string | string[] }> }) {
  const [user, params] = await Promise.all([currentUser(), searchParams]);
  const wanted = parseShelfSort(params.raflar);
  const [club, threads, reviews, top, insights, rooms, wantedShelves] = await Promise.all([
    clubThread(),
    recentThreads(20),
    recentReviews(9),
    topContributors(20),
    user ? shelfInsights(user.id) : Promise.resolve(null),
    roomList(user?.id ?? null),
    communityShelves(wanted ?? "begenilen", user?.id),
  ]);
  // Sekme seçilmediyse ve henüz beğenilen raf yoksa boş liste yerine en kalabalık raflar açılır.
  const fallback = !wanted && !wantedShelves.length;
  const shelfSort = fallback ? "kalabalik" : wanted ?? "begenilen";
  const shelves = fallback ? await communityShelves("kalabalik", user?.id) : wantedShelves;
  const progress = user ? await readMap(user.id, reviews.map((r) => r.seriesId)) : {};
  // Henüz değerlendirme yazmamış ve faydalı oyu almamış üyeler sıralamaya girmez.
  const best = top.filter((t) => t.reviews > 0 || t.helpful > 0).slice(0, 8);
  const badges = insights ? badgeStates(insights).filter((b) => COMMUNITY_BADGES.includes(b.id)) : [];

  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Topluluk" }]}
        title="Topluluk"
        subtitle="Çeviri ve baskı değerlendirmeleri, çıkış günü tartışmaları ve cilt sahiplerine sorular."
        actions={
          <>
            <Link href="/sohbet" className="btn-primary text-xs">Sohbete gir</Link>
            {user && <Link href="/akis" className="glass-btn text-xs">Takip akışım</Link>}
            <Link href="/topluluk/kurallar" className="glass-btn text-xs">Kurallar</Link>
          </>
        }
      >
        {badges.length > 0 && (
          <div className="mag-panel p-4">
            <p className="mb-2 text-xs font-extrabold">Topluluk rozetlerin</p>
            <ul className="grid gap-2 sm:grid-cols-5">
              {badges.map((b) => (
                <li key={b.id} title={b.desc} className={`rounded-xl border border-(--c-line) p-2.5 text-xs ${b.unlocked ? "" : "opacity-70"}`} style={{ borderColor: b.unlocked ? b.tone : "var(--c-line)" }}>
                  <span className="font-extrabold"><BadgeIcon id={b.id} /> {b.name}</span>
                  {b.unlocked ? (
                    <span className="block text-[11px] text-muted">Kazanıldı</span>
                  ) : (
                    <>
                      <span className="mt-1 block h-1.5 overflow-hidden rounded-full border border-[var(--mag-border)]">
                        <span className="block h-full" style={{ width: `${b.pct}%`, background: b.tone }} />
                      </span>
                      <span className="mt-0.5 block text-[11px] text-muted">{b.nudge(b.left)}</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </PageHero>

      {club && (
        <PageBand tone="pk">
          <Link href={`/tartisma/${club.id}`} className="flex flex-wrap items-center justify-between gap-4">
            <span>
              <span className="text-sm font-bold">Ayın serisi</span>
              <span className="block font-display text-2xl leading-tight sm:text-3xl">{club.title}</span>
              <span className="text-sm font-semibold">{club.postCount} yorum · son hareket {timeAgo(club.lastPostAt)}</span>
            </span>
            <span className="btn-primary text-sm">Katıl</span>
          </Link>
        </PageBand>
      )}

      <PageBand tone="gn" ariaLabelledBy="sohbet-odalari" innerClassName="space-y-4">
        <h2 id="sohbet-odalari" className="mag-section-h2">Sohbet odaları</h2>
        <ul className="ch-strip">
          {rooms.filter((r) => r.kind === "room").map((r) => (
            <li key={r.id}>
              <Link href={`/tartisma/${r.id}`}>
                <span aria-hidden><RoomIcon icon={r.icon} kind={r.kind} /></span>
                <b>{r.title}{r.unread > 0 && <i>{r.unread > 99 ? "99+" : r.unread}</i>}</b>
                <small>{r.last ? `${r.last.handle}: ${r.last.text}` : "İlk mesajı sen yaz"}</small>
              </Link>
            </li>
          ))}
        </ul>
      </PageBand>

      <CommunityShelves items={shelves} sort={shelfSort} viewer={user ? { id: user.id, shelfPublic: Boolean(user.shelfPublic && user.handle), handle: user.handle ?? null } : null} />

      <PageBand tone="wh" innerClassName="grid gap-10 lg:grid-cols-[1fr_20rem]">
        <section aria-labelledby="son-basliklar" className="space-y-3">
          <h2 id="son-basliklar" className="mag-section-h2">Son hareketli başlıklar</h2>
          <ThreadList
            items={threads}
            showSeries
            empty={
              <p className="mag-panel p-4 text-sm">
                Henüz başlık yok. Bir seri sayfasından <b>Tartışma</b>ya gir ya da bir cilt sayfasında <b>Sahiplerine sor</b>. İlk katkı verenler &ldquo;Kurucu Üye&rdquo; rozeti kazanır.
              </p>
            }
          />
        </section>
        <aside className="space-y-4">
          <h2 className="mag-section-h2">En faydalı okurlar</h2>
          {best.length ? (
            <ol className="space-y-2">
              {best.map((t, i) => (
                <li key={t.handle} className="flex items-center gap-2 text-sm">
                  <span className="w-6 font-display text-lg">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate"><UserTag handle={t.handle} shelfPublic={t.shelfPublic} /></span>
                  <span className="text-xs text-muted">{t.reviews} değerlendirme, {t.helpful} faydalı</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted">Son 90 günde değerlendirme yazan okurlar, aldıkları &ldquo;faydalı&rdquo; oylarına göre burada görünür.</p>
          )}
          <div className="share-panel text-sm">
            <p className="font-display text-lg leading-tight">Yılını özetledik</p>
            <p className="mt-1 font-semibold">Bu yıl kaç cilt aldın, en çok hangi seriyi topladın? Hikâyende paylaş.</p>
            <Link href={user ? "/kitapligim/ozet" : "/giris?don=%2Fkitapligim%2Fozet"} className="btn-primary mt-2 inline-block text-xs">Yıllık özetimi gör</Link>
          </div>
        </aside>
      </PageBand>

      {reviews.length > 0 && (
        <PageBand tone="yl" innerClassName="space-y-4">
          <h2 className="mag-section-h2">Son baskı değerlendirmeleri</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {reviews.map((r) => (
              <li key={r.id} className="glass-card flex gap-3 p-3">
                <Link href={`/manga/${r.volumeSlug}#inceleme-${r.id}`} className="mag-cv w-16 shrink-0">
                  <Cover title={r.seriesTitle} url={r.coverUrl} fillContainer small sizes="64px" />
                </Link>
                <div className="min-w-0 flex-1 space-y-1">
                  <Link href={`/manga/${r.volumeSlug}#inceleme-${r.id}`} className="block font-extrabold leading-snug hover:underline">
                    {volumeName(r.seriesTitle, r.volumeNumber, r.volumeLabel)}
                  </Link>
                  <p className="text-xs">
                    <UserTag handle={r.handle} shelfPublic={r.shelfPublic} /> · <Stars value={r.overall} /> · {timeAgo(r.createdAt)}
                  </p>
                  {r.body && (
                    <div className="line-clamp-4">
                      <Gated text={r.body} spoilerUpTo={r.spoilerUpTo} readUpTo={progress[r.seriesId] ?? 0} isAuthor={false} />
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </PageBand>
      )}
    </>
  );
}
