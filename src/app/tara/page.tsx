import type { Metadata } from "next";
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { BarcodeScanner } from "@/components/BarcodeScanner";
import { volumeName } from "@/lib/text";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Barkod (ISBN) tara: kitapçıda anında fiyat ve raf kontrolü",
  description: "Kitapçıda veya fuarda manganın arka kapak ISBN barkodunu okut; rafında var mı gör, internetin en ucuz fiyatıyla anında karşılaştır.",
  alternates: { canonical: "/tara" },
};

export default async function ScanPage() {
  const samples = await rows<{ isbn: string; title: string; number: number; label: string | null }>(sql`
    SELECT v.isbn, s.title, v.number, v.label FROM volumes v JOIN series s ON s.id = v.series_id
    WHERE v.isbn IS NOT NULL ORDER BY s.popularity DESC, v.number LIMIT 3`);
  return (
    <div className="max-w-3xl">
      <h1 className="page-title">Barkod (ISBN) tara</h1>
      <p className="mt-1 mb-6 text-muted">
        Kitapçıda ya da fuarda elindeki manganın arka kapağındaki ISBN barkodunu okut: rafında zaten var mı gör, internetin en ucuz fiyatıyla anında karşılaştır veya tek dokunuşla kitaplığına ekle.
      </p>
      <BarcodeScanner sampleIsbns={samples.map((x) => ({ isbn: x.isbn, label: volumeName(x.title, x.number, x.label) }))} />
    </div>
  );
}
