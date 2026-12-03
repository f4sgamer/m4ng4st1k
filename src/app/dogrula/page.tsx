import type { Metadata } from "next";
import { VerifyForm } from "@/components/AccountForms";

export const metadata: Metadata = { title: "E-posta doğrulama", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = (await searchParams).t;
  const t = typeof raw === "string" ? raw.slice(0, 100) : "";
  return (
    <div className="narrow">
      <h1 className="page-title mb-6">E-postanı doğrula</h1>
      <VerifyForm t={t} />
    </div>
  );
}
