import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CannotPost, CommentForm, ReportButton } from "@/components/community/CommunityForms";
import { Gated, PostItem, UserTag } from "@/components/community/CommunityBits";
import { PageBand, PageHero } from "@/components/PageBand";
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

  return (
    <>
      <PageHero
        tone={t.kind === "release" ? "gn" : t.kind === "question" ? "bu" : t.kind === "club" ? "pk" : "yl"}
        crumbs={crumbs}
        eyebrow={
          <>
            <span className="mag-badge mag-badge-ink">{THREAD_KIND_LABEL[t.kind] ?? "Tartışma"}</span>
            {t.pinned && <span className="mag-badge mag-badge-yl">📌 Sabit</span>}
            {t.locked && <span className="mag-badge mag-badge-muted">🔒 Yorumlara kapalı</span>}
            {t.hidden && <span className="mag-badge mag-badge-drop">Gizli (yalnızca yönetici görüyor)</span>}
            {t.spoilerUpTo !== null && <span className="mag-badge mag-badge-muted">⚠ {spoilerLabel(t.spoilerUpTo)}</span>}
          </>
        }
        title={t.title}
        subtitle={
          <>
            <UserTag handle={t.handle} shelfPublic={t.shelfPublic} /> · {timeAgo(t.createdAt)} ·{" "}
            <Link href={`/seri/${t.seriesSlug}`} className="underline">{t.seriesTitle}</Link>
            {t.volumeSlug && t.volumeNumber !== null && (
              <> · <Link href={`/manga/${t.volumeSlug}`} className="underline">{volumeShort(t.volumeNumber, t.volumeLabel)}</Link></>
            )}
          </>
        }
      />
      <PageBand tone="wh" innerClassName="max-w-3xl space-y-6">
        {t.body && (
          <article className="mag-panel p-4 sm:p-5">
            <Gated text={t.body} spoilerUpTo={t.spoilerUpTo} readUpTo={progress} isAuthor={viewerId !== null && viewerId === t.userId} />
            <div className="mt-2 text-right">
              {t.userId && <ReportButton kind="thread" targetId={t.id} loggedIn={Boolean(viewerId)} />}
            </div>
          </article>
        )}

        {progress > 0 && (
          <p className="text-xs font-semibold text-muted">
            🛡️ Spoiler kalkanı açık: bu seride {progress}. cilde kadar okuduğun için daha ilerisini anlatan yorumlar bulanık görünür.
          </p>
        )}

        <section aria-labelledby="yorumlar" className="space-y-3">
          <h2 id="yorumlar" className="mag-section-h2">Yorumlar ({posts.length})</h2>
          {posts.length ? (
            <ul>
              {posts.map((p) => (
                <PostItem key={p.id} p={p} viewerId={viewerId} readUpTo={progress} anchor={`yorum-${p.id}`} seriesWide />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">
              {t.kind === "question" ? "Henüz cevap yok. Bu cilt sende varsa ilk cevabı sen yaz!" : "İlk yorumu sen yaz!"}
            </p>
          )}
        </section>

        {t.locked ? (
          <p className="mag-panel p-4 text-sm font-semibold">🔒 Bu başlık yorumlara kapatıldı.</p>
        ) : problem ? (
          <CannotPost problem={problem} back={`/tartisma/${t.id}`} />
        ) : (
          <CommentForm target="thread" targetId={t.id} maxVolume={maxVol} placeholder={t.kind === "question" ? "Cevabını yaz…" : "Yorumunu yaz…"} />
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
      </PageBand>
    </>
  );
}
