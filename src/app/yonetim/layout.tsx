import type { Metadata } from "next";
import { AdminNav } from "@/components/AdminNav";
import { PageBand, PageHero } from "@/components/PageBand";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Yönetim", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <>
      <PageHero
        tone="bot"
        crumbs={[{ label: "Ana Sayfa", href: "/" }, { label: "Yönetim" }]}
        title="Yönetim Paneli"
        subtitle="Tarama durumu, ortaklık kodları, mağaza ayarları, eşleşmeler ve katalog moderasyonu."
      >
        <AdminNav />
      </PageHero>
      <PageBand tone="wh">{children}</PageBand>
    </>
  );
}
