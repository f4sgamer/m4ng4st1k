import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/AccountForms";
import { currentUser, safeBack } from "@/lib/auth";

export const metadata: Metadata = { title: "Giriş yap", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const back = safeBack((await searchParams).don);
  if (await currentUser()) redirect(back);
  return (
    <div className="narrow">
      <h1 className="page-title mb-6">Giriş yap</h1>
      <LoginForm back={back} />
      <p className="mt-6 flex gap-6 text-sm"><Link href={`/kayit?don=${encodeURIComponent(back)}`} className="underline underline-offset-4">Hesap aç</Link><Link href="/sifre" className="underline underline-offset-4">Parolamı unuttum</Link></p>
    </div>
  );
}
