import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { shelfSeries } from "@/db/queries";
import { Bookcase } from "@/components/Bookcase";
import { filterUrl, parseFilters, type Params } from "@/lib/filters";
import { buildShelves, isPhone } from "@/lib/shelf";

export const metadata: Metadata = {
  title: "Kitaplık: tüm manga serileri",
  description: "Türkçe yayımlanan tüm manga serileri raf raf, alfabetik sırada. Seriyi seç, her cildin en ucuz fiyatını gör.",
  alternates: { canonical: "/manga" },
};

export default async function ShelfPage({ searchParams }: { searchParams: Promise<Params> }) {
  // Eski arama adresleri (/manga?q=...) arama sayfasına taşındı.
  const p = await searchParams;
  const url = filterUrl(parseFilters(p));
  if (url !== "/ara") redirect(url);
  return <Bookcase mobile={isPhone(await headers())} shelves={buildShelves(await shelfSeries())} />;
}
