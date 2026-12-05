import type { Metadata } from "next";
import { MangaAssistant } from "@/components/MangaAssistant";
import { liveInStockSeriesCount, userLibrarySummary } from "@/db/queries";
import { getPublicAiStatus } from "@/lib/ai-config";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Manga Öneri Asistanı — Yapay Zeka Destekli Kişisel Manga Önerileri",
  description:
    "Yapay zeka destekli Manga Öneri Asistanı ile ruh haline, bütçene ve sevdiğin serilere göre hem yeni çıkan dünya mangalarını hem de canlı Türkiye fiyatlı serileri keşfet.",
  alternates: { canonical: "/oneri-asistani" },
};

export default async function RecommendationAssistantPage() {
  const [aiStatus, liveSeriesCount, user] = await Promise.all([
    getPublicAiStatus(),
    liveInStockSeriesCount(),
    currentUser(),
  ]);
  const lib = user ? await userLibrarySummary(user.id) : null;
  const libraryCount = lib ? new Set([...lib.ownedTitles, ...lib.favoriteTitles]).size : 0;

  return (
    <MangaAssistant
      aiStatus={aiStatus}
      liveSeriesCount={liveSeriesCount}
      libraryCount={libraryCount}
      isAdmin={user?.role === "admin"}
    />
  );
}
