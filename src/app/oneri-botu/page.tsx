import type { Metadata } from "next";
import { discoverCatalog } from "@/db/queries";
import { MangaBot } from "@/components/MangaBot";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Manga Öneri Botu — Kriterlerine Göre Manga Önerileri",
  description: "Tür, bütçe, uzunluk ve tamamlanma durumuna göre canlı Türkiye stokları ve en ucuz fiyatlarla sana en uygun manga serilerini bul.",
  alternates: { canonical: "/oneri-botu" },
};

export default async function RecommenderBotPage() {
  const catalog = await discoverCatalog();
  return <MangaBot catalog={catalog} />;
}
