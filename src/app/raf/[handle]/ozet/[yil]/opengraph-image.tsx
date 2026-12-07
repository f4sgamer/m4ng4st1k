import { yearCard } from "@/lib/year-card";
import { emptyYear } from "@/lib/year-summary";
import { publicYear } from "./data";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Mangastik yıllık manga özeti";

export default async function Image({ params }: { params: Promise<{ handle: string; yil: string }> }) {
  const { handle, yil } = await params;
  const d = await publicYear(handle, yil);
  // Raf gizlenmişse boş (anonim) bir kart çizilir; kişisel veri sızmaz.
  return yearCard(d?.summary ?? emptyYear(Number(yil) || new Date().getUTCFullYear()), d?.handle ?? null, "og");
}
