import { Lock, Pin } from "lucide-react";
import Link from "next/link";
import { imgUrl } from "@/lib/chat-shared";
import { ClubForm } from "@/components/community/CommunityForms";
import { moderateAction, threadFlagsAction } from "@/app/topluluk/actions";
import { requireAdmin } from "@/lib/auth";
import { moderationStats, openReports, recentThreads } from "@/lib/community";
import { REPORT_REASONS, timeAgo } from "@/lib/community-shared";

export const dynamic = "force-dynamic";

const REASON = Object.fromEntries(REPORT_REASONS) as Record<string, string>;
const KIND = { review: "Değerlendirme", post: "Yorum", thread: "Başlık" } as const;

export default async function AdminCommunityPage() {
  // Layout'taki kontrol sayfayı korumaz: içerik 404 yanıtının gövdesinde yine gönderilirdi.
  await requireAdmin();
  const [stats, reports, threads] = await Promise.all([moderationStats(), openReports(), recentThreads(30)]);
  return (
    <div className="space-y-8">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ["Açık şikâyet", stats.open],
          ["Değerlendirme", stats.reviews],
          ["Yorum", stats.posts],
          ["Başlık", stats.threads],
          ["Son 7 gün katkı", stats.week],
        ].map(([l, n]) => (
          <div key={l} className="mag-panel p-3">
            <dt className="text-xs font-bold text-muted">{l}</dt>
            <dd className="font-display text-3xl">{n}</dd>
          </div>
        ))}
      </dl>

      <section className="space-y-3">
        <h2 className="mag-section-h2">Şikâyet kuyruğu</h2>
        <p className="text-xs text-muted">
          5651 sayılı Kanun kapsamında yer sağlayıcı olarak, hukuka aykırı içerik bildirimlerini gecikmeden değerlendirip kaldırın. Kaldırılan içerik silinmez, gizlenir (gerekirse geri açılabilir ve kayıt tutulur).
        </p>
        {!reports.length ? (
          <p className="mag-panel p-4 text-sm">Açık şikâyet yok.</p>
        ) : (
          <ul className="space-y-3">
            {reports.map((r) => (
              <li key={`${r.kind}-${r.targetId}`} className="mag-panel space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="mag-badge mag-badge-ink">{KIND[r.kind]}</span>
                  <span className="mag-badge mag-badge-drop">{r.reports} şikâyet</span>
                  {r.reasons.map((x) => <span key={x} className="mag-badge mag-badge-muted">{REASON[x] ?? x}</span>)}
                  {r.hidden && <span className="mag-badge mag-badge-muted">Şu an gizli</span>}
                  <span className="text-muted">ilk: {timeAgo(r.firstAt)}</span>
                  {r.authorHandle && <span className="font-bold">@{r.authorHandle}</span>}
                  {r.href && <Link href={r.href} className="book-a ml-auto">Yerinde gör →</Link>}
                </div>
                <p className="max-h-40 overflow-auto rounded-2xl border border-line p-2 text-sm whitespace-pre-line">{r.body ?? "(içerik silinmiş)"}</p>
                {r.images.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {r.images.map((n) => <a key={n} href={imgUrl(n)} target="_blank" rel="noopener"><img src={imgUrl(n)} alt="Bildirilen görsel" className="h-28 rounded-xl" loading="lazy" /></a>)}
                  </div>
                )}
                {r.details.length > 0 && <p className="text-xs text-muted">Açıklamalar: {r.details.join(" · ")}</p>}
                <form action={moderateAction} className="flex flex-wrap gap-2">
                  <input type="hidden" name="kind" value={r.kind} />
                  <input type="hidden" name="targetId" value={r.targetId} />
                  <button name="action" value="remove" className="glass-btn glass-btn-danger text-xs">Yayından kaldır</button>
                  <button name="action" value="dismiss" className="glass-btn text-xs">Şikâyeti reddet</button>
                  {r.hidden && <button name="action" value="restore" className="glass-btn text-xs">Geri aç</button>}
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <section className="space-y-3">
          <h2 className="mag-section-h2">Son başlıklar</h2>
          <ul className="divide-y divide-[var(--c-line,#ddd)] border-y border-line text-sm">
            {threads.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2 py-2">
                <Link href={`/tartisma/${t.id}`} className="min-w-0 flex-1 truncate font-bold hover:underline">{t.title}</Link>
                <span className="text-xs text-muted">{t.seriesTitle ?? "Genel"} · {t.postCount} mesaj</span>
                {(["pinned", "locked"] as const).map((flag) => (
                  <form key={flag} action={threadFlagsAction}>
                    <input type="hidden" name="threadId" value={t.id} />
                    <input type="hidden" name="flag" value={flag} />
                    <input type="hidden" name="on" value={t[flag] ? "0" : "1"} />
                    <button className={`glass-btn text-[11px] ${t[flag] ? "glass-btn-active" : ""}`}>
                      {flag === "pinned" ? (t.pinned ? <><Pin /> Sabit</> : "Sabitle") : t.locked ? <><Lock /> Kilitli</> : "Kilitle"}
                    </button>
                  </form>
                ))}
                <form action={threadFlagsAction}>
                  <input type="hidden" name="threadId" value={t.id} />
                  <input type="hidden" name="flag" value="hidden" />
                  <input type="hidden" name="on" value="1" />
                  <button className="glass-btn glass-btn-danger text-[11px]">Gizle</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
        <ClubForm />
      </div>
    </div>
  );
}
