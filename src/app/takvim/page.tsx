import type { Metadata } from "next";
import { calendarMonthCounts, calendarVolumes, preorderVolumes } from "@/db/queries";
import { CalendarView } from "@/components/CalendarView";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Manga çıkış takvimi ve ön siparişler",
  description: "Bu ay çıkacak ve yeni çıkan Türkçe manga ciltleri, etkileşimli aylık takvim, ön siparişler ve kişisel takip takvimin.",
  alternates: { canonical: "/takvim" },
};

type Props = { searchParams: Promise<{ ay?: string; benim?: string; sekme?: string }> };

export default async function CalendarPage({ searchParams }: Props) {
  const sp = await searchParams;
  const now = new Date();
  let year = now.getUTCFullYear();
  let month = now.getUTCMonth() + 1;
  if (sp.ay && /^\d{4}-\d{2}$/.test(sp.ay)) {
    const [y, m] = sp.ay.split("-").map(Number);
    if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12) { year = y; month = m; }
  }
  const user = await currentUser();
  const onlyMine = sp.benim === "1" && Boolean(user);
  const initialTab = sp.sekme === "onsiparis" ? "onsiparis" : onlyMine ? "benim" : "ay";
  const todayIso = now.toISOString().slice(0, 10);

  const [items, preorders, monthCounts] = await Promise.all([
    calendarVolumes(year, month, user?.id, onlyMine),
    preorderVolumes(24),
    calendarMonthCounts(year, month),
  ]);

  return (
    <CalendarView
      key={`${year}-${month}-${onlyMine ? "m" : "a"}`}
      year={year}
      month={month}
      todayIso={todayIso}
      initialTab={initialTab}
      loggedIn={Boolean(user)}
      items={items}
      preorders={preorders}
      monthCounts={monthCounts}
    />
  );
}
