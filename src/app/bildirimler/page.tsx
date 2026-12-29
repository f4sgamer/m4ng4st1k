import { AtSign, Bell, BookOpen, CircleQuestionMark, Heart, MessageCircle, Newspaper, Package, Reply, ShieldAlert, ThumbsUp, UserPlus, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ReadAllButton } from "@/components/community/CommunityForms";
import { PageBand, PageHero } from "@/components/PageBand";
import { requireUser } from "@/lib/auth";
import { timeAgo } from "@/lib/community-shared";
import { listNotifications } from "@/lib/notify";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Bildirimler", robots: { index: false } };

const ICON: Record<string, LucideIcon> = {
  follow: UserPlus, shelf_like: Heart, mention: AtSign, quote: Reply, reply_thread: MessageCircle, reply_review: MessageCircle, reply_news: Newspaper, helpful: ThumbsUp, question: CircleQuestionMark, release: Package, club: BookOpen, moderation: ShieldAlert,
};

export default async function NotificationsPage() {
  const user = await requireUser("/bildirimler");
  const list = await listNotifications(user.id);
  const unread = list.filter((n) => !n.read).length;
  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Bildirimler" }]}
        title="Bildirimler"
        subtitle={unread ? `${unread} okunmamış bildirimin var.` : "Hepsini okudun."}
        actions={
          <>
            {unread > 0 && <ReadAllButton />}
            <Link href="/akis" className="glass-btn text-xs">Takip akışım</Link>
          </>
        }
      />
      <PageBand tone="wh" innerClassName="max-w-3xl">
        {!list.length ? (
          <p className="mag-panel p-5 text-sm">
            Henüz bildirimin yok. Bir cildi değerlendirdiğinde, başlık açtığında ya da biri rafını takip ettiğinde burada görürsün.{" "}
            <Link href="/topluluk" className="book-a">Topluluğa göz at</Link>
          </p>
        ) : (
          <ul className="divide-y divide-[var(--c-line,#ddd)] border-y border-line">
            {list.map((n) => {
              const Icon = ICON[n.kind] ?? Bell;
              const inner = (
                <>
                  <span aria-hidden className="text-xl"><Icon /></span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm ${n.read ? "" : "font-extrabold"}`}>{n.text}</span>
                    <span className="text-xs text-muted">{timeAgo(n.createdAt)}</span>
                  </span>
                  {!n.read && <span aria-label="okunmadı" className="size-2.5 shrink-0 rounded-full bg-[var(--mag-cover-bg)]" />}
                </>
              );
              return (
                <li key={n.id}>
                  {n.href ? (
                    <Link href={n.href} className="flex items-center gap-3 px-1 py-3 hover:bg-black/5 dark:hover:bg-white/5">{inner}</Link>
                  ) : (
                    <div className="flex items-center gap-3 px-1 py-3">{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </PageBand>
    </>
  );
}
