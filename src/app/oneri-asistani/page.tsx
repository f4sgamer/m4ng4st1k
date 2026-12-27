import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { MangaAssistant, type AssistantShowcaseCover } from "@/components/MangaAssistant";
import { discoverCatalog, heroFeatured, liveInStockSeriesCount, newest, userLibrarySummary } from "@/db/queries";
import { getPublicAiStatus } from "@/lib/ai-config";
import type { AssistantScope, AssistantStatusPref } from "@/lib/assistant";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMeta({
  title: "Manga Öneri Asistanı — Yapay Zeka ile Kişisel Manga Önerileri",
  description:
    "Ne okuyacağını bilmiyor musun? Yapay zeka destekli Manga Öneri Asistanı ruh haline, bütçene ve sevdiğin serilere göre Türkçe manga önerir, canlı fiyatlarıyla gösterir.",
  ogTitle: "Manga Öneri Asistanı",
  path: "/oneri-asistani",
  keywords: ["manga önerisi", "manga öner", "hangi mangayı okumalıyım", "anime gibi manga"],
});

type Props = {
  searchParams: Promise<{
    sor?: string;
    kapsam?: string;
    butce?: string;
    durum?: string;
  }>;
};

export default async function RecommendationAssistantPage({ searchParams }: Props) {
  const [sp, aiStatus, liveSeriesCount, user, featuredRaw, newestRaw, catalog] = await Promise.all([
    searchParams,
    getPublicAiStatus(),
    liveInStockSeriesCount(),
    currentUser(),
    heroFeatured(5),
    newest(5),
    discoverCatalog(),
  ]);

  const lib = user ? await userLibrarySummary(user.id) : null;
  const libraryCount = lib ? new Set([...lib.ownedTitles, ...lib.favoriteTitles]).size : 0;

  // Kapak vitrini için canlı katalogdan birbirinden farklı 3 öne çıkan seri kapağı seç
  const seenSeries = new Set<string>();
  const featuredCovers: AssistantShowcaseCover[] = [];
  for (const v of [...featuredRaw, ...newestRaw]) {
    if (featuredCovers.length >= 3) break;
    if (!v.coverUrl || seenSeries.has(v.seriesSlug)) continue;
    seenSeries.add(v.seriesSlug);
    featuredCovers.push({
      title: v.seriesTitle,
      slug: v.seriesSlug,
      coverUrl: v.coverUrl,
      price: v.price,
    });
  }

  // "Sevdiğin seriye benzer bul" hızlı çipleri için en popüler canlı seriler
  const popularTitles = catalog
    .filter((s) => s.title.trim().length >= 2 && s.title.trim().length <= 36)
    .slice(0, 8)
    .map((s) => s.title);

  const initialQuery = typeof sp.sor === "string" ? sp.sor.trim().slice(0, 600) : "";
  const initialScope: AssistantScope = sp.kapsam === "tr_stock" ? "tr_stock" : "all";
  const initialStatus: AssistantStatusPref =
    sp.durum === "completed" || sp.durum === "ongoing" || sp.durum === "oneshot" ? sp.durum : "any";
  const rawBudget = typeof sp.butce === "string" ? Number(sp.butce) : NaN;
  const initialBudget =
    Number.isFinite(rawBudget) && rawBudget >= 100 && rawBudget <= 50_000 ? Math.round(rawBudget) : null;

  return (
    <MangaAssistant
      aiStatus={aiStatus}
      liveSeriesCount={liveSeriesCount}
      libraryCount={libraryCount}
      isAdmin={user?.role === "admin"}
      featuredCovers={featuredCovers}
      popularTitles={popularTitles}
      initialQuery={initialQuery}
      initialScope={initialScope}
      initialStatus={initialStatus}
      initialBudget={initialBudget}
    />
  );
}
