import type { Metadata } from "next";
import { ogImages } from "@/lib/og-banners";
import { notFound } from "next/navigation";
import { ChatRoom } from "@/components/chat/ChatRoom";
import { currentUser } from "@/lib/auth";
import { latest, parseTarget, people, threadPrefs } from "@/lib/chat";
import { snippet } from "@/lib/chat-shared";
import { getThread, postingProblem, readUpTo, seriesMaxVolume } from "@/lib/community";
import { THREAD_KIND_LABEL } from "@/lib/community-shared";
import { clip } from "@/lib/seo";
import { volumeShort } from "@/lib/text";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }> };

/** Başlığın üstünde görünen kısa bilgi: "Soru · Berserk 3. Cilt" */
const about = (t: NonNullable<Awaited<ReturnType<typeof getThread>>>) =>
  [t.kind === "room" ? null : THREAD_KIND_LABEL[t.kind] ?? "Tartışma", t.seriesTitle ? `${t.seriesTitle}${t.volumeNumber !== null ? ` ${volumeShort(t.volumeNumber, t.volumeLabel)}` : ""}` : null].filter(Boolean).join(" · ") || null;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getThread(Number((await params).id));
  if (!t || t.hidden) return { title: "Başlık bulunamadı", robots: { index: false } };
  const topic = t.seriesTitle ?? "Manga";
  const description = clip(t.spoilerUpTo === null && t.body ? t.body : `${topic} hakkında ${THREAD_KIND_LABEL[t.kind]?.toLowerCase() ?? "tartışma"}: ${t.title}. ${t.postCount} mesaj.`, 160);
  return {
    title: t.kind === "room" ? `${t.title} — Manga Sohbet Odası` : `${t.title} — ${topic} Tartışma`,
    description,
    alternates: { canonical: `/tartisma/${t.id}` },
    openGraph: { title: t.title, description, type: "article", url: `/tartisma/${t.id}`, images: ogImages(t.kind === "room" ? "sohbet" : "topluluk") },
    // Boş başlıklar dizine eklenmez (ince içerik).
    robots: { index: t.postCount > 0 || Boolean(t.body && t.userId), follow: true },
  };
}

export default async function ThreadPage({ params }: Props) {
  const id = Number((await params).id);
  const target = parseTarget(`t${id}`);
  const t = target && (await getThread(id));
  if (!t || !target) notFound();
  const user = await currentUser();
  if (t.hidden && user?.role !== "admin") notFound();
  const viewer = user?.id ?? null;
  const [initial, folk, progress, maxVolume, prefs] = await Promise.all([
    latest(target, viewer, t.seriesId),
    people(target),
    t.seriesId ? readUpTo(user?.id, t.seriesId) : 0,
    t.seriesId ? seriesMaxVolume(t.seriesId) : 0,
    viewer ? threadPrefs(viewer, id) : null,
  ]);
  const mineOrSafe = t.spoilerUpTo === null || t.userId === viewer || (t.spoilerUpTo > 0 && progress >= t.spoilerUpTo);
  return (
    <ChatRoom
      key={id} room={target.key} initial={initial} people={folk.filter((x) => x.handle !== user?.handle)}
      me={user ? { handle: user.handle, admin: user.role === "admin" } : null}
      problem={postingProblem(user)} back={`/tartisma/${id}`} readUpTo={progress} maxVolume={maxVolume}
      lastRead={prefs?.lastPostId ?? null} muted={prefs?.muted ?? false} now={initial.cursor}
      info={{
        id, title: t.title, sub: about(t), icon: t.icon, cover: t.coverUrl, kind: t.kind, pinned: t.pinned, locked: t.locked, hidden: t.hidden,
        intro: { by: t.handle, text: t.body ? (mineOrSafe ? t.body : snippet(t.body, null, t.spoilerUpTo)) : null, at: Date.parse(t.createdAt) },
        link: t.volumeSlug ? { href: `/manga/${t.volumeSlug}`, label: "Cilde ve fiyatlara bak" } : t.seriesSlug ? { href: `/seri/${t.seriesSlug}`, label: `${t.seriesTitle} serisine git` } : null,
      }}
    />
  );
}
