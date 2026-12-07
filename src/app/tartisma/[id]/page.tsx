import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CannotPost, CommentForm, ReportButton } from "@/components/community/CommunityForms";
import { Avatar } from "@/components/community/Avatar";
import { Gated, PostItem, TalkList, UserTag } from "@/components/community/CommunityBits";
import { threadFlagsAction } from "@/app/topluluk/actions";
import { currentUser } from "@/lib/auth";
import { getThread, postingProblem, postsForThread, readUpTo, seriesMaxVolume } from "@/lib/community";
import { THREAD_KIND_LABEL, spoilerLabel, timeAgo } from "@/lib/community-shared";
import { clip } from "@/lib/seo";
import { volumeShort } from "@/lib/text";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getThread(Number((await params).id));
  if (!t || t.hidden) return { title: "Başlık bulunamadı", robots: { index: false } };
  const description = clip(t.spoilerUpTo === null && t.body ? t.body : `${t.seriesTitle} hakkında ${THREAD_KIND_LABEL[t.kind]?.toLowerCase() ?? "tartışma"}: ${t.title}. ${t.postCount} yorum.`, 160);
  return {
    title: `${t.title} — ${t.seriesTitle} Tartışma`,
    description,
    alternates: { canonical: `/tartisma/${t.id}` },
    openGraph: { title: t.title, description, type: "article", url: `/tartisma/${t.id}` },
    // Boş başlıklar dizine eklenmez (ince içerik).
    robots: { index: t.postCount > 0 || Boolean(t.body && t.userId), follow: true },
  };
}

export default async function ThreadPage({ params }: Props) {
  const t = await getThread(Number((await params).id));
  if (!t) notFound();
  const user = await currentUser();
  const isAdmin = user?.role === "admin";
  if (t.hidden && !isAdmin) notFound();
  const [posts, progress, maxVol] = await Promise.all([postsForThread(t.id, t.seriesId), readUpTo(user?.id, t.seriesId), seriesMaxVolume(t.seriesId)]);
  const problem = postingProblem(user);
  const viewerId = user?.id ?? null;
  const crumbs = [
    { label: "Ana sayfa", href: "/" },
    { label: "Topluluk", href: "/topluluk" },
    { label: t.seriesTitle, href: `/seri/${t.seriesSlug}/tartisma` },
    { label: THREAD_KIND_LABEL[t.kind] ?? "Tartışma" },
  ];

  const people = new Set<string>([t.handle ?? "Mangastik", ...posts.map((p) => p.handle ?? "")].filter(Boolean));
  const faces = [...people].slice(0, 5);
  const kindTone = t.kind === "release" ? "gn" : t.kind === "question" ? "bu" : t.kind === "club" ? "pk" : "yl";

  return (
    <div className="talk-stage">
      <div className="mag-in max-w-3xl space-y-7 py-6 sm:py-8">
        <nav aria-label="Konum" className="mag-crumb">
          {crumbs.map((c, i) => (
            <span key={`${c.label}-${i}`} className="inline-flex items-center gap-1.5">
              {i > 0 && <span aria-hidden>/</span>}
              {c.href ? <Link href={c.href}>{c.label}</Link> : <span className="font-extrabold">{c.label}</span>}
            </span>
          ))}
        </nav>

        {/* Konu bilgisi: tür, seri, kaç kişi konuşuyor */}
        <div className="flex flex-wrap items-center gap-2">
          <span className={`talk-chip talk-ava-${kindTone}`}>{THREAD_KIND_LABEL[t.kind] ?? "Tartışma"}</span>
          <Link href={`/seri/${t.seriesSlug}`} className="talk-chip hover:underline">📚 {t.seriesTitle}</Link>
          {t.volumeSlug && t.volumeNumber !== null && (
            <Link href={`/manga/${t.volumeSlug}`} className="talk-chip hover:underline">{volumeShort(t.volumeNumber, t.volumeLabel)}</Link>
          )}
          {t.pinned && <span className="talk-chip">📌 Sabit</span>}
          {t.locked && <span className="talk-chip">🔒 Kapalı</span>}
          {t.hidden && <span className="talk-chip talk-ava-brand">Gizli</span>}
          <span className="ml-auto inline-flex items-center gap-2 text-xs font-bold">
            <span className="flex -space-x-2">
              {faces.map((h) => <Avatar key={h} handle={h === "Mangastik" ? null : h} size="sm" />)}
            </span>
            {people.size} kişi · {posts.length} yorum
          </span>
        </div>

        {/* Konuyu açan: büyük konuşma balonu, başlık balonun içinde */}
        <article className="talk-row">
          <Avatar handle={t.handle} size="lg" />
          <div className="talk-bubble talk-bubble-op">
            <div className="talk-meta">
              <UserTag handle={t.handle} shelfPublic={t.shelfPublic} />
              <span className="talk-dim">konuyu açtı · <time dateTime={t.createdAt}>{timeAgo(t.createdAt)}</time></span>
              {t.spoilerUpTo !== null && <span className="talk-chip !py-0 !text-[10px]">⚠ {spoilerLabel(t.spoilerUpTo)}</span>}
            </div>
            <h1 className="font-display text-2xl leading-tight sm:text-3xl">{t.title}</h1>
            {t.body && (
              <div className="mt-3">
                <Gated text={t.body} spoilerUpTo={t.spoilerUpTo} readUpTo={progress} isAuthor={viewerId !== null && viewerId === t.userId} />
              </div>
            )}
            {t.userId && viewerId !== t.userId && (
              <div className="mt-2 text-right text-xs opacity-70">
                <ReportButton kind="thread" targetId={t.id} loggedIn={Boolean(viewerId)} />
              </div>
            )}
          </div>
        </article>

        {progress > 0 && (
          <p className="mx-auto w-fit rounded-full border-2 border-[var(--mag-border)] bg-[var(--c-card-solid)] px-3 py-1 text-center text-xs font-semibold">
            🛡️ {progress}. cilde kadar okudun; daha ilerisini anlatan yorumlar bulanık görünür.
          </p>
        )}

        <section aria-labelledby="yorumlar" className="space-y-5">
          <h2 id="yorumlar" className="flex items-center gap-3 text-xs font-extrabold tracking-widest uppercase">
            <span className="h-[2.5px] flex-1 bg-[var(--mag-border)]" />
            {posts.length ? `${posts.length} cevap` : "Cevaplar"}
            <span className="h-[2.5px] flex-1 bg-[var(--mag-border)]" />
          </h2>
          {posts.length ? (
            <TalkList>
              {posts.map((p) => (
                <PostItem key={p.id} p={p} viewerId={viewerId} readUpTo={progress} anchor={`yorum-${p.id}`} seriesWide />
              ))}
            </TalkList>
          ) : (
            <div className="talk-row">
              <span className="talk-ava talk-ava-md border-dashed !shadow-none" aria-hidden>?</span>
              <div className="talk-bubble talk-bubble-ghost">
                <span className="talk-typing" aria-hidden><i /><i /><i /></span>
                <p className="text-sm font-semibold">
                  {t.kind === "question" ? "Henüz cevap yok. Bu cilt sende varsa ilk cevabı sen yaz!" : "Sohbet seni bekliyor. İlk cevabı sen yaz!"}
                </p>
              </div>
            </div>
          )}
        </section>

        {t.locked ? (
          <p className="talk-bubble text-sm font-semibold">🔒 Bu başlık yorumlara kapatıldı.</p>
        ) : problem ? (
          <CannotPost problem={problem} back={`/tartisma/${t.id}`} />
        ) : (
          <CommentForm
            target="thread"
            targetId={t.id}
            maxVolume={maxVol}
            handle={user?.handle ?? null}
            placeholder={t.kind === "question" ? "Cevabını yaz…" : `@${t.handle ?? "Mangastik"} ve diğerlerine cevap yaz…`}
          />
        )}

        {isAdmin && (
          <div className="flex flex-wrap gap-2 border-t-2 border-line pt-4">
            <span className="text-xs font-extrabold">Yönetici:</span>
            {(["pinned", "locked", "hidden"] as const).map((flag) => (
              <form key={flag} action={threadFlagsAction}>
                <input type="hidden" name="threadId" value={t.id} />
                <input type="hidden" name="flag" value={flag} />
                <input type="hidden" name="on" value={t[flag] ? "0" : "1"} />
                <button className="glass-btn text-xs">
                  {flag === "pinned" ? (t.pinned ? "Sabitlemeyi kaldır" : "Sabitle") : flag === "locked" ? (t.locked ? "Kilidi aç" : "Kilitle") : t.hidden ? "Görünür yap" : "Gizle"}
                </button>
              </form>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
