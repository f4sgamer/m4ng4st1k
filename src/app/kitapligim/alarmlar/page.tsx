import type { Metadata } from "next";
import { AccountTabs } from "@/components/AccountTabs";
import { AlertList } from "@/components/AlertList";
import { requireUser } from "@/lib/auth";
import { mailReady } from "@/lib/mail";
import { myAlerts } from "@/lib/mine";

export const metadata: Metadata = { title: "Fiyat alarmlarım", robots: { index: false } };

export default async function Page() {
  const user = await requireUser("/kitapligim/alarmlar");
  return (
    <>
      <AccountTabs at="/kitapligim/alarmlar" />
      {!(user.verified && mailReady()) && <p className="mb-6 text-sm text-muted">{mailReady() ? "Alarmların e-postayla gelmesi için Hesap sayfasından adresini doğrula." : "E-posta gönderimi henüz açık değil; hedefe inen ciltler burada görünür."}</p>}
      <AlertList list={await myAlerts(user.id)} />
    </>
  );
}
