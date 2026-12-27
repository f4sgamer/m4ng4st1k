import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSeries } from "@/db/queries";
import { CannotPost, ThreadForm } from "@/components/community/CommunityForms";
import { ThreadList } from "@/components/community/CommunityBits";
import { PageBand, PageHero } from "@/components/PageBand";
import { currentUser } from "@/lib/auth";
import { postingProblem, seriesMaxVolume, threadsForSeries } from "@/lib/community";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await getSeries((await params).slug);
  if (!s) return { title: "Bulunamadı" };
  return pageMeta({
    ogTitle: `${s.title} Tartışmaları`,
    banner: "topluluk",
    title: `${s.title} Tartışma ve Yorumlar — Türkçe Baskı, Çeviri, Yeni Ciltler`,
    description: `${s.title} (${s.publisher}) okurlarının tartışmaları: Türkçe baskı ve çeviri yorumları, yeni cilt çıkış günü başlıkları ve cilt sahiplerine sorular.`,
    path: `/seri/${s.slug}/tartisma`,
  });
}

export default async function SeriesDiscussionPage({ params }: Props) {
  const s = await getSeries((await params).slug);
  if (!s) notFound();
  const [user, threads, maxVol] = await Promise.all([currentUser(), threadsForSeries(s.id), seriesMaxVolume(s.id)]);
  const problem = postingProblem(user);
  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Topluluk", href: "/topluluk" }, { label: s.title, href: `/seri/${s.slug}` }, { label: "Tartışma" }]}
        title={`${s.title} tartışmaları`}
        subtitle={`${s.publisher} baskısı hakkında konuş: çeviri, baskı kalitesi, yeni ciltler ve hikâye. Spoiler kalkanı, okuduğun cilde göre ilerisini gizler.`}
        actions={<Link href={`/seri/${s.slug}`} className="glass-btn text-xs">Seri sayfası</Link>}
      />
      <PageBand tone="wh" innerClassName="grid gap-8 lg:grid-cols-[1fr_22rem]">
        <section aria-labelledby="basliklar" className="space-y-3">
          <h2 id="basliklar" className="mag-section-h2">Başlıklar ({threads.length})</h2>
          <ThreadList
            items={threads}
            empty={<p className="mag-panel p-4 text-sm">Bu seride henüz başlık yok. İlk başlığı sen aç; ilk konuşmayı başlatanlar &ldquo;Kurucu Üye&rdquo; rozeti kazanır.</p>}
          />
        </section>
        <aside className="space-y-3">
          <div className="mag-panel space-y-3 p-4">
            <h2 className="font-display text-lg">Yeni başlık aç</h2>
            {problem ? (
              <CannotPost problem={problem} back={`/seri/${s.slug}/tartisma`} />
            ) : (
              <ThreadForm seriesId={s.id} maxVolume={maxVol} titlePlaceholder={`Ör. ${s.title} çevirisi önceki baskıdan iyi mi?`} cta="Başlığı aç" />
            )}
          </div>
          <p className="text-xs text-muted">
            Belirli bir cilt hakkında soru sormak için cilt sayfasındaki <b>Sahiplerine sor</b> kutusunu kullan; soru, o cildi rafında tutan okurlara gider.{" "}
            <Link href="/topluluk/kurallar" className="underline">Topluluk kuralları</Link>
          </p>
        </aside>
      </PageBand>
    </>
  );
}
