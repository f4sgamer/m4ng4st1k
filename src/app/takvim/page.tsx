import type { Metadata } from "next";
import Link from "next/link";
import { calendarVolumes, preorderVolumes, type CalendarItem } from "@/db/queries";
import { CalendarMonthNav } from "@/components/CalendarMonthNav";
import { Cover } from "@/components/Cover";
import { currentUser } from "@/lib/auth";
import { formatPrice, volumeName } from "@/lib/text";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Manga çıkış takvimi ve ön siparişler",
  description: "Bu ay çıkacak ve yeni çıkan Türkçe manga ciltleri, ön siparişe açılan mangalar, kişisel takip takvimin ve tahmini aylık manga bütçen.",
  alternates: { canonical: "/takvim" },
};

const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "long", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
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
  const [items, preorders] = await Promise.all([
    calendarVolumes(year, month, user?.id, onlyMine),
    preorderVolumes(18),
  ]);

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
    <div className="space-y-6">
      {/* Belirgin Ay Geçişi ve Yüklenme Geri Bildirimi */}
      <CalendarMonthNav year={year} month={month} onlyMine={onlyMine} count={items.length} />

      {/* Ön Siparişe Açılan & Yakında Çıkacak Mangalar */}
      {preorders.length > 0 && (
        <section aria-labelledby="onsiparis-takvim" className="glass p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <span className="inline-block rounded-full bg-amber-400/90 px-2.5 py-0.5 text-[11px] font-bold text-stone-950">
                Ön Sipariş &amp; Yakında
              </span>
              <h2 id="onsiparis-takvim" className="mt-1 font-display text-xl font-bold">
                Ön siparişe açılan ve yakında çıkacak mangalar ({preorders.length})
              </h2>
            </div>
            <p className="text-xs text-muted">Yayınevi ve mağaza listelerinden otomatik güncellenir</p>
          </div>
          <ul className="no-scrollbar flex gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {preorders.map((v) => (
              <li key={v.id} className="w-36 shrink-0 sm:w-auto">
                <Link href={`/manga/${v.slug}`} prefetch={false} className="glass-card group flex h-full flex-col p-2.5">
                  <div className="relative overflow-hidden rounded-xl">
                    <Cover title={v.seriesTitle} number={v.number} url={v.coverUrl} small sizes="(max-width: 640px) 144px, 180px" out={v.price === null} borrowed={v.borrowed} />
                    <span className="absolute top-1.5 left-1.5 rounded-full bg-amber-400/95 px-2 py-0.5 text-[10px] font-bold text-stone-950">
                      Ön Sipariş
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 px-0.5 text-xs leading-tight font-semibold group-hover:text-accent2 sm:text-sm">
                    {volumeName(v.seriesTitle, v.number, v.label)}
                  </p>
                  <p className="px-0.5 text-[11px] text-muted">{v.publisher}</p>
                  {v.releaseDate && (
                    <p className="px-0.5 text-[11px] font-semibold text-accent2">{shortDate(v.releaseDate)}</p>
                  )}
                  <p className="mt-auto px-0.5 pt-1.5 font-mono text-sm font-bold text-price">
                    {v.price !== null ? formatPrice(v.price) : "Fiyat bekleniyor"}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Sekme & Aylık Bütçe Özeti */}
      <div className="glass flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="flex flex-wrap gap-1.5">
          <Link href={link(curParam, false)} className={`tab ${!onlyMine ? "tab-on" : ""}`}>Tüm ciltler</Link>
          {user ? (
            <Link href={link(curParam, true)} className={`tab ${onlyMine ? "tab-on" : ""}`}>Sadece takip ettiğim seriler</Link>
          ) : (
            <Link href={`/giris?don=${encodeURIComponent("/takvim?benim=1")}`} className="tab">Kişisel takvim için giriş yap</Link>
          )}
        </div>
        {items.length > 0 && (
          <p className="text-xs sm:text-sm">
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
          <p className="mt-4 flex flex-wrap justify-center gap-2.5 text-xs">
            <Link href={link(shift(year, month, -1), onlyMine)} className="glass-btn rounded-full px-4 py-1.5">← Önceki aya bak</Link>
            <Link href={link(shift(year, month, 1), onlyMine)} className="glass-btn rounded-full px-4 py-1.5">Sonraki aya bak →</Link>
            {onlyMine && <Link href={link(curParam, false)} className="glass-btn rounded-full px-4 py-1.5">Tüm ciltleri gör</Link>}
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {[...byDay.entries()].map(([date, list]) => (
            <section key={date}>
              <h2 className="mb-3.5 flex flex-wrap items-center gap-2.5 font-display text-lg font-semibold sm:text-xl">
                <time dateTime={date}>{dayLabel(date)}</time>
                {list[0]?.upcoming && (
                  <span className="rounded-full bg-amber-400/95 px-2.5 py-0.5 font-sans text-xs font-bold text-stone-950">
                    Ön Sipariş / Yakında
                  </span>
                )}
              </h2>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {list.map((v) => (
                  <li key={v.id}>
                    <Link href={`/manga/${v.slug}`} prefetch={false} className="glass-card group flex h-full flex-col p-2.5">
                      <div className="relative overflow-hidden rounded-xl">
                        <Cover title={v.seriesTitle} number={v.number} url={v.coverUrl} small sizes="(max-width: 640px) 45vw, 180px" out={v.price === null} borrowed={v.borrowed} />
                        {v.isPreorder && (
                          <span className="absolute top-1.5 right-1.5 rounded-full bg-amber-400/95 px-2 py-0.5 text-[10px] font-bold text-stone-950">
                            Ön Sipariş
                          </span>
                        )}
                        {v.followed && (
                          <span className="absolute top-1.5 left-1.5 rounded-full bg-stone-900/90 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                            Takibinde
                          </span>
                        )}
                      </div>
                      <p className="mt-2 line-clamp-2 px-0.5 text-sm leading-tight font-semibold group-hover:text-accent2">
                        {volumeName(v.seriesTitle, v.number, v.label)}
                      </p>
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
