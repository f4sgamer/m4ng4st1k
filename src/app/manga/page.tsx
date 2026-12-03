import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { shelfSeries } from "@/db/queries";
import { SeriesCatalog } from "@/components/SeriesCatalog";
import { filterUrl, parseFilters, type Params } from "@/lib/filters";
import { buildShelves } from "@/lib/shelf";

export const metadata: Metadata = {
  title: "Tüm manga serileri ve en ucuz fiyatları",
  description: "Türkçe yayımlanan tüm manga serileri kategoriye göre listelenir. Seriyi seç, her cildin en ucuz fiyatını karşılaştır.",
  alternates: { canonical: "/manga" },
};

export default async function CatalogPage({ searchParams }: { searchParams: Promise<Params> }) {
  // Eski arama adresleri (/manga?q=...) arama sayfasına taşındı.
  const p = await searchParams;
  const url = filterUrl(parseFilters(p));
  if (url !== "/ara") redirect(url);
  return <SeriesCatalog shelves={buildShelves(await shelfSeries())} />;
}
