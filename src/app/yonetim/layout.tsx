import type { Metadata } from "next";
import { AdminShell } from "@/components/AdminShell";
import { adminCounts } from "@/db/admin";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Yönetim", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <AdminShell counts={await adminCounts()}>{children}</AdminShell>;
}
