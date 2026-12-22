"use client";
import Link from "next/link";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <section className="mag-band mag-pk !py-16 sm:!py-24">
      <div className="mag-in">
        <div className="mag-panel-hard mx-auto max-w-lg p-7 text-center sm:p-10">
          <span className="mag-badge mag-badge-new font-display text-lg">HATA</span>
          <h1 className="font-display mt-4 text-3xl sm:text-4xl">Sayfa açılamadı</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
            Fiyatlar şu anda yüklenemiyor. Birazdan tekrar deneyebilirsin.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => retry()} className="btn-primary text-sm">
              Tekrar dene
            </button>
            <Link href="/" className="glass-btn text-sm">
              Ana sayfaya dön
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
