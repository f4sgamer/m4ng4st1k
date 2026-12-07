import Link from "next/link";
import { ReportButton } from "./CommunityForms";
import { SpoilerGate } from "./SpoilerGate";
import type { PostRow, ThreadRow } from "@/lib/community";
import { THREAD_KIND_LABEL, spoilerHidden, spoilerLabel, timeAgo } from "@/lib/community-shared";
import { volumeShort } from "@/lib/text";

/** @kullanıcı etiketi: rafı herkese açıksa rafına bağlanır. */
export function UserTag({ handle, shelfPublic }: { handle: string | null; shelfPublic: boolean }) {
  if (!handle) return <span className="font-extrabold">Mangastik</span>;
  return shelfPublic ? (
    <Link href={`/raf/${handle}`} className="font-extrabold hover:underline">@{handle}</Link>
  ) : (
    <span className="font-extrabold">@{handle}</span>
  );
}

/** Düz metin gövde (HTML/bağlantı işlenmez; satır sonları korunur). */
export function Body({ text, className = "" }: { text: string; className?: string }) {
  return <p className={`text-sm leading-relaxed break-words whitespace-pre-line ${className}`}>{text}</p>;
}

export function Gated({ text, spoilerUpTo, readUpTo, isAuthor }: { text: string; spoilerUpTo: number | null; readUpTo: number; isAuthor: boolean }) {
  return (
    <SpoilerGate hidden={spoilerHidden(spoilerUpTo, readUpTo, isAuthor)} label={spoilerLabel(spoilerUpTo)}>
      <Body text={text} />
    </SpoilerGate>
  );
}

export function Stars({ value, size = "text-sm" }: { value: number | null; size?: string }) {
  if (value === null) return null;
  const full = Math.round(value);
  return (
    <span className={`${size} whitespace-nowrap`} aria-label={`5 üzerinden ${value}`}>
      <span className="text-[#f5a400]">{"★".repeat(full)}</span>
      <span className="text-muted opacity-40">{"★".repeat(5 - full)}</span>
    </span>
  );
}

export function PostItem({
  p, viewerId, readUpTo, anchor, seriesWide = false,
}: {
  p: PostRow; viewerId: string | null; readUpTo: number; anchor: string; seriesWide?: boolean;
}) {
  return (
    <li id={anchor} className="scroll-mt-24 border-b-2 border-line py-3 last:border-b-0">
      <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <UserTag handle={p.handle} shelfPublic={p.shelfPublic} />
        {seriesWide && p.ownedInSeries !== null && p.ownedInSeries > 0 && (
          <span className="mag-badge mag-badge-ok !text-[10px]">📚 Bu seriden {p.ownedInSeries} cilt kitaplığında</span>
        )}
        <a href={`#${anchor}`} className="text-muted hover:underline">
          <time dateTime={p.createdAt}>{timeAgo(p.createdAt)}</time>
        </a>
        <span className="ml-auto">
          <ReportButton kind="post" targetId={p.id} loggedIn={Boolean(viewerId)} />
        </span>
      </div>
      <Gated text={p.body} spoilerUpTo={p.spoilerUpTo} readUpTo={readUpTo} isAuthor={viewerId === p.userId} />
    </li>
  );
}

export function ThreadList({ items, showSeries = false, empty }: { items: ThreadRow[]; showSeries?: boolean; empty?: React.ReactNode }) {
  if (!items.length) return <>{empty ?? null}</>;
  return (
    <ul className="divide-y-2 divide-[var(--c-line,#ddd)] border-y-2 border-line">
      {items.map((t) => (
        <li key={t.id}>
          <Link href={`/tartisma/${t.id}`} className="flex items-start gap-3 px-1 py-3 hover:bg-black/5 dark:hover:bg-white/5">
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-1.5">
                {t.pinned && <span className="mag-badge mag-badge-yl !text-[10px]">📌 Sabit</span>}
                <span className={`mag-badge !text-[10px] ${t.kind === "release" ? "mag-badge-new" : t.kind === "question" ? "mag-badge-info" : t.kind === "club" ? "mag-badge-drop" : "mag-badge-muted"}`}>
                  {THREAD_KIND_LABEL[t.kind] ?? "Tartışma"}
                </span>
                {t.spoilerUpTo !== null && <span className="mag-badge mag-badge-muted !text-[10px]">⚠ {spoilerLabel(t.spoilerUpTo)}</span>}
                {t.locked && <span className="mag-badge mag-badge-muted !text-[10px]">🔒</span>}
              </span>
              <span className="mt-1 block font-extrabold leading-snug">{t.title}</span>
              <span className="mt-0.5 block text-xs text-muted">
                {showSeries && <>{t.seriesTitle}{t.volumeNumber !== null ? ` · ${volumeShort(t.volumeNumber, t.volumeLabel)}` : ""} · </>}
                {t.handle ? `@${t.handle}` : "Mangastik"} · son hareket {timeAgo(t.lastPostAt)}
              </span>
            </span>
            <span className="shrink-0 text-center">
              <span className="block font-display text-xl leading-none">{t.postCount}</span>
              <span className="text-[10px] font-bold text-muted">yorum</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
