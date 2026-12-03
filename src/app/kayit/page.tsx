import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/AccountForms";
import { currentUser, safeBack } from "@/lib/auth";

export const metadata: Metadata = { title: "Hesap aç", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const back = safeBack((await searchParams).don);
  if (await currentUser()) redirect(back);
  return (
    <div className="narrow">
      <h1 className="page-title mb-2">Hesap aç</h1>
      <p className="mb-6 text-muted">Fiyat alarmı kur, sende olan ciltleri işaretle, eksiklerin en ucuzunu gör.</p>
      <RegisterForm back={back} />
      <p className="mt-6 text-sm"><Link href={`/giris?don=${encodeURIComponent(back)}`} className="underline underline-offset-4">Hesabım var</Link></p>
    </div>
  );
}
