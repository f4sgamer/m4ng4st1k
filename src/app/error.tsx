"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="py-16 text-center">
      <h1 className="font-display text-4xl font-bold">Sayfa açılamadı</h1>
      <p className="mt-3 mb-6 text-muted">Fiyatlar şu anda yüklenemiyor. Birazdan tekrar dene.</p>
      <button onClick={reset} className="cursor-pointer bg-accent px-6 py-3 font-semibold text-on-accent">Tekrar dene</button>
    </div>
  );
}
