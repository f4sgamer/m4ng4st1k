import type { Metadata } from "next";
import { SHOW_SECONDHAND } from "@/lib/config";

export const metadata: Metadata = SHOW_SECONDHAND
  ? {}
  : { robots: { index: false, follow: false } };

export default function SecondhandLayout({ children }: { children: React.ReactNode }) {
  if (SHOW_SECONDHAND) return children;
  return (
    <>
      <p role="status" className="mx-auto mt-4 max-w-3xl rounded-2xl border border-[var(--glass-border)] bg-bg px-4 py-3 text-center text-sm font-bold">
        İkinci el pazarı henüz açık değil. Şimdilik yeni ilan, teklif ve sipariş alınmıyor.
      </p>
      {children}
    </>
  );
}
