import type { Metadata } from "next";
import { AccountTabs } from "@/components/AccountTabs";
import { AlertList } from "@/components/AlertList";
import { PageBand, PageHero } from "@/components/PageBand";
import { requireUser } from "@/lib/auth";
import { mailReady } from "@/lib/mail";
import { myAlerts } from "@/lib/mine";

export const metadata: Metadata = { title: "Fiyat alarmlarım", robots: { index: false } };

export default async function Page() {
  const user = await requireUser("/kitapligim/alarmlar");
  const alerts = await myAlerts(user.id);

  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[
          { label: "Ana sayfa", href: "/" },
          { label: "Kitaplığım", href: "/kitapligim" },
          { label: "Alarmlarım" },
        ]}
        title="Fiyat & Stok Alarmlarım"
        subtitle={
          !(user.verified && mailReady())
            ? mailReady()
              ? "Alarmların e-postayla gelmesi için Profil Ayarları sayfasından adresini doğrula."
              : "E-posta gönderimi henüz açık değil; hedefe inen ciltler burada görünür."
            : `${alerts.length} kayıtlı alarm · Fiyat düştüğünde veya stok açıldığında anında haber veririz.`
        }
      >
        <AccountTabs at="/kitapligim/alarmlar" />
      </PageHero>

      <PageBand tone="wh">
        <AlertList list={alerts} />
      </PageBand>
    </>
  );
}
