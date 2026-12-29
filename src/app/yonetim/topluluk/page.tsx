import { Lock, Pin } from "lucide-react";
import Link from "next/link";
import { imgUrl } from "@/lib/chat-shared";
import { AdminTabs, pickTab, Stats } from "@/components/AdminTabs";
import { ClubForm } from "@/components/community/CommunityForms";
import { moderateAction, saveBotSettingsAction, threadFlagsAction, triggerBotCycleAction } from "@/app/topluluk/actions";
import { requireAdmin } from "@/lib/auth";
import { moderationStats, openReports, recentThreads } from "@/lib/community";
import { ensureBotPersonas, getBotOverview } from "@/lib/community-bots";
import { REPORT_REASONS, timeAgo } from "@/lib/community-shared";

export const dynamic = "force-dynamic";

const REASON = Object.fromEntries(REPORT_REASONS) as Record<string, string>;
const KIND = { review: "Değerlendirme", post: "Yorum", thread: "Başlık" } as const;

export default async function AdminCommunityPage({ searchParams }: { searchParams: Promise<{ sekme?: string }> }) {
  // Layout'taki kontrol sayfayı korumaz: içerik 404 yanıtının gövdesinde yine gönderilirdi.
  await requireAdmin();
  const tab = pickTab((await searchParams).sekme, ["sikayetler", "basliklar", "aktiflik"] as const);
  await ensureBotPersonas();
  const [stats, reports, threads, bots] = await Promise.all([moderationStats(), openReports(), recentThreads(30), getBotOverview()]);
  return (
    <div className="space-y-4">
      <Stats items={[["Açık şikâyet", stats.open], ["Değerlendirme", stats.reviews], ["Yorum", stats.posts], ["Başlık", stats.threads], ["Katkı", stats.week, "son 7 gün"]]} />
      <AdminTabs base="/yonetim/topluluk" active={tab} tabs={[
        { key: "sikayetler", label: "Şikâyetler", count: reports.length }, { key: "basliklar", label: "Başlıklar" }, { key: "aktiflik", label: "Sohbet aktifliği" },
      ]} />

      {tab === "sikayetler" && <section className="space-y-3">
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
                <p className="max-h-40 overflow-auto rounded-md bg-bg p-2 text-sm whitespace-pre-line">{r.body ?? "(içerik silinmiş)"}</p>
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
                  <button name="action" value="remove" className="glass-btn glass-btn-danger">Yayından kaldır</button>
                  <button name="action" value="dismiss" className="glass-btn">Şikâyeti reddet</button>
                  {r.hidden && <button name="action" value="restore" className="glass-btn">Geri aç</button>}
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>}

      {tab === "basliklar" && <div className="grid items-start gap-4 lg:grid-cols-[1fr_22rem]">
        <section className="space-y-3">
          <h2 className="mag-section-h2">Son başlıklar</h2>
          <ul className="mag-panel divide-y divide-line text-sm">
            {threads.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <Link href={`/tartisma/${t.id}`} className="min-w-0 flex-1 truncate font-bold hover:underline">{t.title}</Link>
                <span className="text-xs text-muted">{t.seriesTitle ?? "Genel"} · {t.postCount} mesaj</span>
                {(["pinned", "locked"] as const).map((flag) => (
                  <form key={flag} action={threadFlagsAction}>
                    <input type="hidden" name="threadId" value={t.id} />
                    <input type="hidden" name="flag" value={flag} />
                    <input type="hidden" name="on" value={t[flag] ? "0" : "1"} />
                    <button className={`glass-btn ${t[flag] ? "glass-btn-active" : ""}`}>
                      {flag === "pinned" ? (t.pinned ? <><Pin /> Sabit</> : "Sabitle") : t.locked ? <><Lock /> Kilitli</> : "Kilitle"}
                    </button>
                  </form>
                ))}
                <form action={threadFlagsAction}>
                  <input type="hidden" name="threadId" value={t.id} />
                  <input type="hidden" name="flag" value="hidden" />
                  <input type="hidden" name="on" value="1" />
                  <button className="glass-btn glass-btn-danger">Gizle</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
        <ClubForm />
      </div>}

      {tab === "aktiflik" && <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="mag-section-h2">Sohbet aktiflik üyeleri ({bots.members.length})</h2>
            <p className="text-xs text-muted">
              Motor: <b>{bots.aiLabel}</b> · Bugün {bots.todayMessages}/{bots.settings.dailyMessageCap} mesaj, {bots.todayThreads}/{bots.settings.dailyThreadCap} yeni konu
              {bots.pendingQueue > 0 ? ` · ${bots.pendingQueue} devam mesajı kuyrukta` : ""}
              {` · Profil etkileşimi: ${bots.totalShelfLikes} raf beğenisi, ${bots.totalShelfFollows} raf takibi`}
            </p>
          </div>
          <form action={triggerBotCycleAction}>
            <button type="submit" className="btn-primary">Şimdi 1 sohbet turu çalıştır</button>
          </form>
        </div>

        <form action={saveBotSettingsAction} className="mag-panel flex flex-wrap items-end gap-3 p-4 text-xs">
          <label className="flex items-center gap-2 font-bold">
            <input type="checkbox" name="enabled" value="1" defaultChecked={bots.settings.enabled} />
            Otomatik sohbet aktifliği açık
          </label>
          <label className="flex flex-col gap-1 font-bold">
            Günlük mesaj tavanı
            <input type="number" name="dailyMessageCap" min={5} max={120} defaultValue={bots.settings.dailyMessageCap} className="mag-input w-24 text-xs" />
          </label>
          <label className="flex flex-col gap-1 font-bold">
            Günlük yeni konu tavanı
            <input type="number" name="dailyThreadCap" min={0} max={8} defaultValue={bots.settings.dailyThreadCap} className="mag-input w-24 text-xs" />
          </label>
          <button type="submit" className="glass-btn">Ayarları kaydet</button>
          {bots.settings.lastSummary && (
            <p className="w-full text-muted">
              Son hareket ({bots.settings.lastRunAt ? timeAgo(bots.settings.lastRunAt) : "yok"}): {bots.settings.lastSummary}
            </p>
          )}
        </form>

        <ul className="grid gap-2 sm:grid-cols-2">
          {bots.members.map((m) => (
            <li key={m.key} className="mag-panel flex flex-col gap-1 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {m.shelfPublic ? (
                  <Link href={`/raf/${m.handle}`} className="font-extrabold hover:underline">@{m.handle}</Link>
                ) : (
                  <span className="font-extrabold">@{m.handle}</span>
                )}
                <span className="text-muted">
                  {m.posts} mesaj · {m.threads} konu
                  {m.shelfPublic ? ` · ${m.likes} beğeni · ${m.followers} takipçi` : ""}
                  {` · ${m.lastSpokeAt ? timeAgo(m.lastSpokeAt) : "henüz yazmadı"}`}
                </span>
              </div>
              <p className="text-muted">{m.summary}</p>
            </li>
          ))}
        </ul>
      </section>}
    </div>
  );
}
