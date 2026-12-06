import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { calendarMonthCounts, calendarVolumes, preorderVolumes } from "@/db/queries";
import { CalendarView } from "@/components/CalendarView";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMeta({
  title: "Manga Çıkış Takvimi — Bu Ay Çıkacak ve Yeni Çıkan Türkçe Mangalar",
  description:
    "Bu ay ve gelecek ay çıkacak Türkçe manga ciltleri, yeni çıkan mangalar, ön sipariş fiyatları ve yayınevlerinin manga çıkış tarihleri tek takvimde.",
  path: "/takvim",
  keywords: ["manga çıkış takvimi", "yeni çıkan mangalar", "bu ay çıkacak mangalar", "manga ön sipariş", "yeni manga"],
});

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
