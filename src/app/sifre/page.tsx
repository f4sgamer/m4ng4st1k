import type { Metadata } from "next";
import Link from "next/link";
import { AskResetForm, ResetForm } from "@/components/AccountForms";
import { PageBand } from "@/components/PageBand";
import { mailReady } from "@/lib/mail";

export const metadata: Metadata = { title: "Parola yenile", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = (await searchParams).t;
  const t = typeof raw === "string" ? raw.slice(0, 100) : "";
  return (
    <PageBand tone="wh" className="!py-10 sm:!py-14">
      <div className="mag-panel-hard mx-auto max-w-md overflow-hidden">
        <div className="mag-bot border-b-[3px] border-[var(--mag-border)] px-6 py-5">
          <p className="text-xs font-extrabold tracking-wide text-[var(--mag-yellow)] uppercase">Hesap Güvenliği</p>
          <h1 className="font-display mt-1 text-3xl">{t ? "Yeni parola belirle" : "Parolamı unuttum"}</h1>
        </div>
        <div className="p-6">
          {t ? (
            <ResetForm t={t} />
          ) : mailReady() ? (
            <AskResetForm />
          ) : (
            <p className="text-sm text-muted">E-posta gönderimi henüz açık değil, parola şu anda yenilenemiyor.</p>
          )}
          <div className="mt-6 border-t-2 border-line pt-4 text-sm">
            <Link href="/giris" className="book-a">‹ Giriş sayfasına dön</Link>
          </div>
        </div>
      </div>
    </PageBand>
  );
}
