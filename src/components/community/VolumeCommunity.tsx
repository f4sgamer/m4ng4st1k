import Link from "next/link";
import { CannotPost, CommentForm, HelpfulButton, ReportButton, ReviewForm, ThreadForm } from "./CommunityForms";
import { Gated, PostItem, Stars, TalkList, ThreadList, UserTag } from "./CommunityBits";
import type { User } from "@/lib/auth";
import {
  myReview, ownersCount, postingProblem, readUpTo, reviewSummary, reviewsForVolume, threadsForVolume,
} from "@/lib/community";
import { AXES, timeAgo } from "@/lib/community-shared";

/** Cilt sayfasındaki topluluk bölümü: baskı değerlendirmeleri, spoiler kalkanı, sahiplerine soru ve çıkış günü başlığı. */
export async function VolumeCommunity({
  user, volume, series, viewerOwns,
}: {
  user: User | null;
  viewerOwns: boolean;
  volume: { id: number; slug: string; number: number; name: string };
  series: { id: number; slug: string; title: string; volumes: number };
}) {
  const [summary, reviews, mine, progress, threads, owners] = await Promise.all([
    reviewSummary(volume.id),
    reviewsForVolume(volume.id, user?.id),
    user ? myReview(user.id, volume.id) : Promise.resolve(null),
    readUpTo(user?.id, series.id),
    threadsForVolume(volume.id),
    ownersCount(volume.id),
  ]);
  const problem = postingProblem(user);
  const back = `/manga/${volume.slug}`;
  const viewerId = user?.id ?? null;
  const asker = Math.max(0, owners - (viewerOwns ? 1 : 0));

  return (
    <section className="mag-sec border-t-[3px] border-[var(--mag-border)]" aria-labelledby="okur-degerlendirmeleri">
      <div className="mag-in space-y-6">
        <div className="mag-hd">
          <h2 id="okur-degerlendirmeleri">Okur değerlendirmeleri {summary.count > 0 && `(${summary.count})`}</h2>
          <Link href={`/seri/${series.slug}/tartisma`}>{series.title} tartışmaları</Link>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,20rem)_1fr]">
          {/* Özet */}
          <div className="mag-panel space-y-3 p-4">
            {summary.count > 0 ? (
              <>
                <div className="flex items-end gap-3">
                  <span className="font-display text-5xl leading-none">{summary.overall?.toLocaleString("tr-TR") ?? "–"}</span>
                  <span className="pb-1">
                    <Stars value={summary.overall} size="text-lg" />
                    <span className="block text-xs text-muted">{summary.count} değerlendirme</span>
                  </span>
                </div>
                <dl className="space-y-1.5">
                  {AXES.map((a) => {
                    const v = summary[a.key];
                    return (
                      <div key={a.key} className="flex items-center gap-2 text-xs">
                        <dt className="w-28 shrink-0 font-bold">{a.label}</dt>
                        <dd className="flex flex-1 items-center gap-2">
                          <span className="h-2.5 flex-1 border-2 border-[var(--mag-border)]">
                            <span className="block h-full bg-[#f5a400]" style={{ width: `${((v ?? 0) / 5) * 100}%` }} />
                          </span>
                          <span className="w-7 text-right font-extrabold">{v?.toLocaleString("tr-TR") ?? "–"}</span>
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </>
            ) : (
              <p className="text-sm">
                <b>Bu cilt henüz değerlendirilmedi.</b> Çeviri, baskı ve kâğıt kalitesi hakkında ilk yazan sen ol; Türkçe baskı hakkındaki bu bilgiler başka hiçbir yerde yok.
              </p>
            )}
            <p className="border-t-2 border-line pt-2 text-[11px] text-muted">
              Puanlar Türkçe baskıya aittir. <span className="font-bold">📚 Kitaplığında var</span> rozeti, yazarın bu cildi rafına eklediğini gösterir.
            </p>
          </div>

          {/* Form + liste */}
          <div className="space-y-4">
            {problem ? (
              <CannotPost problem={problem} back={back} />
            ) : (
              <ReviewForm volumeId={volume.id} volumeNumber={volume.number} initial={mine} />
            )}

            {reviews.length > 0 && (
              <ol className="space-y-3">
                {reviews.map((r) => (
                  <li key={r.id} id={`inceleme-${r.id}`} className="glass-card scroll-mt-24 p-4">
                    <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <UserTag handle={r.handle} shelfPublic={r.shelfPublic} />
                      {r.owned && <span className="mag-badge mag-badge-ok !text-[10px]">📚 Kitaplığında var{r.read ? " · okudu" : ""}</span>}
                      <Stars value={r.overall} />
                      <time dateTime={r.createdAt} className="text-muted">{timeAgo(r.createdAt)}</time>
                      <span className="ml-auto"><ReportButton kind="review" targetId={r.id} loggedIn={Boolean(viewerId)} /></span>
                    </div>
                    <ul className="mb-2 flex flex-wrap gap-1.5">
                      {AXES.filter((a) => r[a.key] !== null).map((a) => (
                        <li key={a.key} className="border-2 border-line px-1.5 py-0.5 text-[11px] font-bold">
                          {a.label}: {r[a.key]}/5
                        </li>
                      ))}
                    </ul>
                    {r.body && <Gated text={r.body} spoilerUpTo={r.spoilerUpTo} readUpTo={progress} isAuthor={viewerId === r.userId} />}
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <HelpfulButton reviewId={r.id} count={r.helpful} voted={r.voted} disabled={viewerId === r.userId} loggedIn={Boolean(viewerId)} />
                      {r.replies.length > 0 && <span className="text-xs font-bold text-muted">💬 {r.replies.length} cevap</span>}
                    </div>
                    {(r.replies.length > 0 || !problem) && (
                      <details className="mt-2" open={r.replies.length > 0 && r.replies.length <= 3}>
                        <summary className="cursor-pointer text-xs font-extrabold">{r.replies.length ? "Cevaplar" : "Cevap yaz"}</summary>
                        {r.replies.length > 0 && (
                          <div className="mt-3">
                            <TalkList compact>
                              {r.replies.map((p) => (
                                <PostItem key={p.id} p={p} viewerId={viewerId} readUpTo={progress} anchor={`cevap-${p.id}`} compact />
                              ))}
                            </TalkList>
                          </div>
                        )}
                        {!problem && <div className="mt-2"><CommentForm target="review" targetId={r.id} maxVolume={series.volumes} placeholder="Bu incelemeye cevap yaz…" compact /></div>}
                      </details>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>

        {/* Sahiplerine sor + bu cildin başlıkları */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="share-panel space-y-3">
            <p className="text-[11px] font-extrabold tracking-wide uppercase opacity-75">Sahiplerine sor</p>
            <h3 className="font-display text-2xl leading-tight">
              {asker > 0 ? <>Bu cilt {asker} kişinin kitaplığında</> : <>Bu cilt hakkında bir sorun mu var?</>}
            </h3>
            <p className="text-sm font-semibold">
              {asker > 0
                ? "Baskısı, çevirisi ya da kâğıdı hakkında sor; soru, cildi rafında tutan birkaç okura bildirim olarak gider. Kim olduklarını göstermeyiz."
                : "Sorunu yaz; cildi rafına ekleyen ilk okurlar ve seriyi takip edenler görebilir."}
            </p>
            {problem ? (
              <CannotPost problem={problem} back={back} />
            ) : (
              <ThreadForm
                seriesId={series.id}
                volumeId={volume.id}
                kind="question"
                maxVolume={series.volumes}
                titlePlaceholder={`Ör. ${volume.name} baskısında sayfa kayması var mı?`}
                cta="Soruyu gönder"
              />
            )}
          </div>
          <div className="space-y-2">
            <h3 className="font-display text-lg">Bu cildin başlıkları</h3>
            <ThreadList
              items={threads}
              empty={<p className="text-sm text-muted">Henüz başlık yok. Cilt çıktığında çıkış günü tartışması otomatik açılır.</p>}
            />
            <Link href={`/seri/${series.slug}/tartisma`} className="book-a text-xs">Tüm {series.title} tartışmaları →</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
