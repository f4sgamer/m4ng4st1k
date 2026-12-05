import type { Metadata } from "next";
import { VerifyForm } from "@/components/AccountForms";
import { PageBand } from "@/components/PageBand";

export const metadata: Metadata = { title: "E-posta doğrulama", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = (await searchParams).t;
  const t = typeof raw === "string" ? raw.slice(0, 100) : "";
  return (
    <PageBand tone="wh" className="!py-10 sm:!py-14">
      <div className="mag-panel-hard mx-auto max-w-md overflow-hidden">
        <div className="mag-gn border-b-[3px] border-[var(--mag-border)] px-6 py-5">
          <p className="text-xs font-extrabold tracking-wide uppercase opacity-85">Hesap Doğrulama</p>
          <h1 className="font-display mt-1 text-3xl">E-postanı doğrula</h1>
        </div>
        <div className="p-6">
          <VerifyForm t={t} />
        </div>
      </div>
    </PageBand>
  );
}
