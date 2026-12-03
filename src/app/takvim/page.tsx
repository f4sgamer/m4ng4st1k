import type { Metadata } from "next";
import Link from "next/link";
import { calendarVolumes, type CalendarItem } from "@/db/queries";
import { Cover } from "@/components/Cover";
import { currentUser } from "@/lib/auth";
import { formatPrice, volumeName } from "@/lib/text";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Manga çıkış takvimi ve aylık bütçe",
  description: "Bu ay çıkacak ve yeni çıkan Türkçe manga ciltleri, kişisel takip takvimin ve tahmini aylık manga bütçen.",
  alternates: { canonical: "/takvim" },
};

const monthLabel = (y: number, m: number) =>
  new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "long", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const shift = (y: number, m: number, d: number) => {
  const dt = new Date(Date.UTC(y, m - 1 + d, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
};

type Props = { searchParams: Promise<{ ay?: string; benim?: string }> };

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
  const items = await calendarVolumes(year, month, user?.id, onlyMine);

  const byDay = new Map<string, CalendarItem[]>();
  for (const item of items) {
    const key = item.releaseDate ?? "Tarihsiz";
    byDay.set(key, [...(byDay.get(key) ?? []), item]);
  }
  const priced = items.filter((i) => i.price !== null);
  const totalBudget = priced.reduce((n, i) => n + i.price!, 0);
  const followedItems = items.filter((i) => i.followed);
  const followedBudget = followedItems.reduce((n, i) => n + (i.price ?? 0), 0);
  const curParam = `${year}-${String(month).padStart(2, "0")}`;
  const link = (ay: string, benim: boolean) => `/takvim?ay=${ay}${benim ? "&benim=1" : ""}`;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Çıkış takvimi</h1>
          <p className="mt-1 text-muted capitalize">{monthLabel(year, month)} · {items.length} cilt</p>
        </div>
        <nav aria-label="Ay seçimi" className="flex items-center gap-2 text-xs font-semibold">
          <Link href={link(shift(year, month, -1), onlyMine)} className="glass-pill px-3.5 py-1.5">← Önceki ay</Link>
          <Link href={`/takvim${onlyMine ? "?benim=1" : ""}`} className="glass-pill px-3.5 py-1.5">Bu ay</Link>
          <Link href={link(shift(year, month, 1), onlyMine)} className="glass-pill px-3.5 py-1.5">Sonraki ay →</Link>
        </nav>
      </div>

      {/* Sekme & Aylık Bütçe Özeti */}
      <div className="glass mb-6 flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="flex flex-wrap gap-1.5">
          <Link href={link(curParam, false)} className={`tab ${!onlyMine ? "tab-on" : ""}`}>Tüm ciltler</Link>
          {user ? (
            <Link href={link(curParam, true)} className={`tab ${onlyMine ? "tab-on" : ""}`}>Sadece takip ettiğim seriler</Link>
          ) : (
            <Link href={`/giris?don=${encodeURIComponent("/takvim?benim=1")}`} className="tab">Kişisel takvim için giriş yap</Link>
          )}
        </div>
        {items.length > 0 && (
          <p className="text-sm">
            {onlyMine ? (
              <>Bu ay takip ettiğin serilerden <b>{items.length}</b> cilt · tahmini bütçe <b className="font-mono text-price">{formatPrice(totalBudget)}</b></>
            ) : (
              <>
                Aylık toplam ({priced.length} stoklu cilt): <b className="font-mono text-price">{formatPrice(totalBudget)}</b>
                {user && followedItems.length > 0 && <> · Takip ettiklerin: <b>{followedItems.length}</b> cilt (<b className="font-mono text-price">{formatPrice(followedBudget)}</b>)</>}
              </>
            )}
          </p>
        )}
      </div>

      {!items.length ? (
        <div className="glass p-8 text-center text-muted">
          <p>{onlyMine ? "Bu ay takip ettiğin serilerden yeni cilt kaydı yok." : "Bu ay için kayıtlı yeni manga çıkışı bulunamadı."}</p>
          <p className="mt-3 flex justify-center gap-4 text-sm">
            <Link href={link(shift(year, month, -1), onlyMine)} className="book-a">Önceki aya bak</Link>
            {onlyMine && <Link href={link(curParam, false)} className="book-a">Tüm ciltleri gör</Link>}
          </p>
        </div>
      ) : (
        <div className="space-y-10">
          {[...byDay.entries()].map(([date, list]) => (
            <section key={date}>
              <h2 className="mb-4 flex items-center gap-3 font-display text-xl font-semibold">
                <time dateTime={date}>{dayLabel(date)}</time>
                {list[0]?.upcoming && <span className="rounded-full bg-amber-300/90 px-2.5 py-0.5 font-sans text-xs font-bold text-stone-900">Yakında</span>}
              </h2>
              <ul className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {list.map((v) => (
                  <li key={v.id}>
                    <Link href={`/manga/${v.slug}`} prefetch={false} className="glass-card group flex h-full flex-col p-2.5">
                      <div className="relative overflow-hidden rounded-xl">
                        <Cover title={v.seriesTitle} number={v.number} url={v.coverUrl} small sizes="(max-width: 640px) 45vw, 180px" out={v.price === null} borrowed={v.borrowed} />
                        {v.followed && <span className="absolute top-1.5 left-1.5 rounded-full bg-stone-900/90 px-2 py-0.5 text-[10px] font-bold text-amber-300">Takibinde</span>}
                      </div>
                      <p className="mt-2 line-clamp-2 px-0.5 text-sm leading-tight font-semibold group-hover:text-accent2">{volumeName(v.seriesTitle, v.number, v.label)}</p>
                      <p className="px-0.5 text-xs text-muted">{v.publisher}</p>
                      {v.price !== null ? (
                        <p className="mt-auto px-0.5 pt-2 font-mono text-base font-bold text-price">{formatPrice(v.price)}</p>
                      ) : (
                        <p className="mt-auto px-0.5 pt-2 text-xs text-muted">{v.upcoming ? "Ön sipariş bekleniyor" : "Stokta yok"}</p>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
