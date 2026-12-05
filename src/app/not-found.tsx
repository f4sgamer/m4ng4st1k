import type { Metadata } from "next";
import Link from "next/link";
import { PageBand } from "@/components/PageBand";

export const metadata: Metadata = { title: "Bulunamadı" };

export default function NotFound() {
  return (
    <PageBand tone="yl" className="!py-16 sm:!py-24">
      <div className="mag-panel-hard mx-auto max-w-lg p-7 text-center sm:p-10">
        <span className="mag-badge mag-badge-new font-display text-lg">404</span>
        <h1 className="font-display mt-4 text-3xl sm:text-4xl">Bu cilt rafta yok</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
          Aradığın sayfa taşınmış ya da baskısı tükenmiş olabilir. Katalogdan devam edebilirsin.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn-primary text-sm">Ana sayfaya dön</Link>
          <Link href="/manga" className="glass-btn text-sm">Tüm seriler</Link>
          <Link href="/ara" className="glass-btn text-sm">Manga ara</Link>
        </div>
      </div>
    </PageBand>
  );
}
