import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Bulunamadı" };

export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="font-display text-4xl font-bold">Bu cilt rafta yok</h1>
      <p className="mt-3 text-muted">Bağlantı değişmiş olabilir. <Link href="/manga" className="text-accent underline">Tüm mangalara bak</Link></p>
    </div>
  );
}
