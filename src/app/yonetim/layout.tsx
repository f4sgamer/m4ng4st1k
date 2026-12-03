import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Yönetim", robots: { index: false, follow: false } };
const TABS = [
  ["/yonetim", "Durum"],
  ["/yonetim/ortaklik", "Ortaklık"],
  ["/yonetim/magazalar", "Mağazalar"],
  ["/yonetim/eslesmeler", "Eşleşmeler"],
  ["/yonetim/yayinevleri", "Yayınevleri"],
  ["/yonetim/seriler", "Seriler"],
  ["/yonetim/ikinci-el", "İkinci El"],
] as const;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <>
      <h1 className="page-title mb-3">Yönetim</h1>
      <nav aria-label="Yönetim" className="mb-6 flex gap-x-6 overflow-x-auto border-b border-line">{TABS.map(([h, t]) => <Link key={h} href={h} className="tab">{t}</Link>)}</nav>
      {children}
    </>
  );
}
