import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/AccountForms";
import { PageBand } from "@/components/PageBand";
import { currentUser, safeBack } from "@/lib/auth";

export const metadata: Metadata = { title: "Giriş yap", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const back = safeBack((await searchParams).don);
  if (await currentUser()) redirect(back);
  return (
    <PageBand tone="wh" className="!py-10 sm:!py-14">
      <div className="mag-panel-hard mx-auto max-w-md overflow-hidden">
        <div className="mag-cov border-b-[3px] border-[var(--mag-border)] px-6 py-5">
          <p className="text-xs font-extrabold tracking-wide uppercase opacity-90">Mangastik Üyeliği</p>
          <h1 className="font-display mt-1 text-3xl">Giriş yap</h1>
        </div>
        <div className="p-6">
          <LoginForm back={back} />
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t-2 border-line pt-4 text-sm">
            <Link href={`/kayit?don=${encodeURIComponent(back)}`} className="book-a">Hesap aç</Link>
            <Link href="/sifre" className="font-bold text-muted underline underline-offset-4 hover:text-ink">Parolamı unuttum</Link>
          </div>
        </div>
      </div>
    </PageBand>
  );
}
