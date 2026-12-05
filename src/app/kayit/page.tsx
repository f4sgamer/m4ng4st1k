import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/AccountForms";
import { PageBand } from "@/components/PageBand";
import { currentUser, safeBack } from "@/lib/auth";

export const metadata: Metadata = { title: "Hesap aç", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const back = safeBack((await searchParams).don);
  if (await currentUser()) redirect(back);
  return (
    <PageBand tone="wh" className="!py-10 sm:!py-14">
      <div className="mag-panel-hard mx-auto max-w-md overflow-hidden">
        <div className="mag-yl border-b-[3px] border-[var(--mag-border)] px-6 py-5">
          <p className="text-xs font-extrabold tracking-wide uppercase opacity-85">Ücretsiz Üyelik</p>
          <h1 className="font-display mt-1 text-3xl">Hesap aç</h1>
          <p className="mt-1 text-xs font-semibold opacity-90 sm:text-sm">
            Fiyat alarmı kur, sende olan ciltleri işaretle, eksiklerin en ucuzunu gör.
          </p>
        </div>
        <div className="p-6">
          <RegisterForm back={back} />
          <div className="mt-6 border-t-2 border-line pt-4 text-sm">
            <span className="text-muted">Zaten üye misin? </span>
            <Link href={`/giris?don=${encodeURIComponent(back)}`} className="book-a">Giriş yap</Link>
          </div>
        </div>
      </div>
    </PageBand>
  );
}
