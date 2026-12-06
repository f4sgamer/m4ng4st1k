import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { sql } from "drizzle-orm";
import { BarcodeScanner } from "@/components/BarcodeScanner";
import { PageBand, PageHero } from "@/components/PageBand";
import { rows } from "@/db/client";
import { volumeName } from "@/lib/text";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMeta({
  title: "Barkod (ISBN) Tara: Kitapçıda Anında Manga Fiyat Karşılaştırma",
  description:
    "Kitapçıda veya fuarda manganın arka kapak ISBN barkodunu okut; rafında var mı gör, internetin en ucuz manga fiyatıyla anında karşılaştır.",
  path: "/tara",
});

type Props = { searchParams: Promise<{ kamera?: string; isbn?: string }> };

export default async function ScanPage({ searchParams }: Props) {
  const [sp, samples] = await Promise.all([
    searchParams,
    rows<{ isbn: string; title: string; number: number; label: string | null }>(sql`
      SELECT v.isbn, s.title, v.number, v.label FROM volumes v JOIN series s ON s.id = v.series_id
      WHERE v.isbn IS NOT NULL ORDER BY s.popularity DESC, v.number LIMIT 3`),
  ]);
  const autoCamera = sp.kamera === "1" || sp.kamera === "true";
  const initialIsbn = typeof sp.isbn === "string" ? sp.isbn.replace(/\D/g, "").slice(0, 13) : "";

  return (
    <>
      <PageHero
        tone="bot"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Barkod (ISBN) Tara" }]}
        eyebrow={<span className="mag-badge mag-badge-preorder">FUAR &amp; KİTAPÇI ASİSTANI</span>}
        title="Barkod (ISBN) tara"
        subtitle="Kitapçıda ya da fuarda elindeki manganın arka kapağındaki ISBN barkodunu okut: rafında zaten var mı gör, internetin en ucuz fiyatıyla anında karşılaştır veya tek dokunuşla kitaplığına ekle."
      />

      <PageBand tone="wh">
        <div className="mx-auto max-w-3xl">
          <BarcodeScanner
            sampleIsbns={samples.map((x) => ({ isbn: x.isbn, label: volumeName(x.title, x.number, x.label) }))}
            autoCamera={autoCamera}
            initialIsbn={initialIsbn}
          />
        </div>
      </PageBand>
    </>
  );
}
