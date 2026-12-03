import type { Metadata } from "next";
import { AskResetForm, ResetForm } from "@/components/AccountForms";
import { mailReady } from "@/lib/mail";

export const metadata: Metadata = { title: "Parola yenile", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = (await searchParams).t;
  const t = typeof raw === "string" ? raw.slice(0, 100) : "";
  return (
    <div className="narrow">
      <h1 className="page-title mb-6">{t ? "Yeni parola belirle" : "Parolamı unuttum"}</h1>
      {t ? <ResetForm t={t} /> : mailReady() ? <AskResetForm /> : <p className="text-muted">E-posta gönderimi henüz açık değil, parola şu anda yenilenemiyor.</p>}
    </div>
  );
}
