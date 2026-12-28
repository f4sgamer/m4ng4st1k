"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import type { CalendarItem, VolumeCard } from "@/db/queries";
import { fold, formatPrice, volumeName } from "@/lib/text";
import { Cover } from "./Cover";
import { MangaCard } from "./MangaCard";
import { PageBand, PageHero } from "./PageBand";

const MONTH_FMT = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" });
const DAY_LONG_FMT = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "long", timeZone: "UTC" });
const MONTH_NAME_FMT = new Intl.DateTimeFormat("tr-TR", { month: "long", timeZone: "UTC" });
const WEEKDAY_FMT = new Intl.DateTimeFormat("tr-TR", { weekday: "long", timeZone: "UTC" });

const WEEKDAYS = [
  ["Pazartesi", "Pt"], ["Salı", "Sa"], ["Çarşamba", "Ça"], ["Perşembe", "Pe"], ["Cuma", "Cu"], ["Cumartesi", "Ct"], ["Pazar", "Pz"],
] as const;
const DAY_MS = 86_400_000;

const isoDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

function shiftMonth(y: number, m: number, delta: number) {
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return {
    y: dt.getUTCFullYear(),
    m: dt.getUTCMonth() + 1,
    iso: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`,
    label: MONTH_FMT.format(dt),
  };
}

function buildMonthGrid(year: number, month: number): (string | null)[] {
  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  // Pazartesi = 0 ... Pazar = 6
  const startOffset = (firstDay.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: startOffset }, () => null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/** "Bugün çıkıyor", "Yarın", "3 gün kaldı", "2 gün önce çıktı" gibi göreli gün etiketi. */
function relativeDay(iso: string, todayIso: string): string | null {
  const diff = Math.round((isoDate(iso).getTime() - isoDate(todayIso).getTime()) / DAY_MS);
  if (diff === 0) return "Bugün çıkıyor";
  if (diff === 1) return "Yarın";
  if (diff === -1) return "Dün çıktı";
  if (diff > 0) return `${diff} gün kaldı`;
  return diff >= -14 ? `${-diff} gün önce çıktı` : null;
}

type TabMode = "ay" | "onsiparis" | "benim";

export function CalendarView({
  year,
  month,
  todayIso,
  initialTab,
  loggedIn,
  items,
  preorders,
  monthCounts,
}: {
  year: number;
  month: number;
  todayIso: string;
  initialTab: TabMode;
  loggedIn: boolean;
  items: CalendarItem[];
  preorders: VolumeCard[];
  monthCounts: Record<string, number>;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [tab, setTab] = useState<TabMode>(initialTab);
  const [publisher, setPublisher] = useState<string>("Tümü");
  const [query, setQuery] = useState<string>("");

  const cur = shiftMonth(year, month, 0);
  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const quickMonths = [-2, -1, 0, 1, 2, 3].map((d) => shiftMonth(year, month, d));
  const isThisMonth = todayIso.slice(0, 7) === cur.iso;

  const navigate = (iso?: string, nextTab: TabMode = tab) => {
    const p = new URLSearchParams();
    if (iso) p.set("ay", iso);
    if (nextTab === "benim" && loggedIn) p.set("benim", "1");
    if (nextTab === "onsiparis") p.set("sekme", "onsiparis");
    const qs = p.toString();
    setPublisher("Tümü");
    startTransition(() => {
      router.push(qs ? `/takvim?${qs}` : "/takvim");
    });
  };

  const switchTab = (nextTab: TabMode) => {
    setTab(nextTab);
    setPublisher("Tümü");
    if (nextTab === "benim" && initialTab !== "benim") {
      navigate(cur.iso, "benim");
    } else if (nextTab === "ay" && initialTab === "benim") {
      navigate(cur.iso, "ay");
    }
  };

  const publishers = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of items) map.set(it.publisher, (map.get(it.publisher) ?? 0) + 1);
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [items]);

  const filtered = useMemo(() => {
    const q = fold(query.trim());
    return items.filter((it) => {
      if (publisher !== "Tümü" && it.publisher !== publisher) return false;
      if (q && !fold(`${it.seriesTitle} ${it.publisher} ${it.number}`).includes(q)) return false;
      return true;
    });
  }, [items, publisher, query]);

  const dayItems = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const it of filtered) {
      if (!it.releaseDate) continue;
      map.set(it.releaseDate, [...(map.get(it.releaseDate) ?? []), it]);
    }
    return map;
  }, [filtered]);

  const days = useMemo(() => [...dayItems.entries()].sort(([a], [b]) => a.localeCompare(b)), [dayItems]);
  const gridCells = useMemo(() => buildMonthGrid(year, month), [year, month]);
  // Hafta sonu çıkış yoksa o iki sütun daralır, yer hafta içine kalır.
  const quietWeekend = useMemo(
    () => items.every((it) => !it.releaseDate || isoDate(it.releaseDate).getUTCDay() % 6 !== 0),
    [items],
  );

  const priced = filtered.filter((i) => i.price !== null);
  const totalBudget = priced.reduce((sum, i) => sum + i.price!, 0);
  const hasFilter = Boolean(publisher !== "Tümü" || query.trim());

  const clearFilters = () => {
    setPublisher("Tümü");
    setQuery("");
  };

  const monthNav = (
    <div className="cal-nav">
      <div className="cal-nav-m">
        <button type="button" disabled={isPending} onClick={() => navigate(prev.iso)} aria-label={`Önceki ay: ${prev.label}`} className="cal-arrow">
          ‹
        </button>
        <h2>{cur.label}</h2>
        <button type="button" disabled={isPending} onClick={() => navigate(next.iso)} aria-label={`Sonraki ay: ${next.label}`} className="cal-arrow">
          ›
        </button>
      </div>
      <div className="mag-tabs min-w-0" role="group" aria-label="Aylar">
        {quickMonths.map((qm) => {
          const isCur = qm.iso === cur.iso;
          const cnt = monthCounts[qm.iso] ?? 0;
          return (
            <button
              key={qm.iso}
              type="button"
              disabled={isPending || isCur}
              aria-current={isCur ? "date" : undefined}
              aria-label={`${qm.label}: ${cnt} cilt`}
              onClick={() => navigate(qm.iso)}
              className={`cal-month ${isCur ? "cal-month-on" : ""}`}
            >
              {MONTH_NAME_FMT.format(isoDate(`${qm.iso}-01`))} <span>{cnt}</span>
            </button>
          );
        })}
        {!isThisMonth && (
          <button type="button" disabled={isPending} onClick={() => navigate(undefined)} className="cal-month cal-month-now">
            Bu aya dön
          </button>
        )}
      </div>
    </div>
  );

  /** Duvar takvimi: her günün kutusunda o gün çıkan ciltlerin kapakları; kutu aşağıdaki güne götürür. */
  const wall = (
    <div className={`cal-wall ${quietWeekend ? "cal-wall-wk" : ""}`} role="group" aria-label={`${cur.label} çıkış günleri`}>
      {WEEKDAYS.map(([long, short]) => (
        <div key={long} className="cal-wd" aria-hidden>
          <span>{long}</span>
          <span>{short}</span>
        </div>
      ))}
      {gridCells.map((iso, idx) => {
        if (!iso) return <div key={`e-${idx}`} className="cal-c cal-c-off" aria-hidden />;
        const list = dayItems.get(iso);
        const num = <b className={`cal-c-d ${iso === todayIso ? "cal-c-today" : ""}`}>{Number(iso.slice(8, 10))}</b>;
        if (!list) return <div key={iso} className="cal-c cal-c-none" aria-hidden={iso !== todayIso}>{num}</div>;
        const more = list.length > 3 ? list.length - 2 : 0;
        return (
          <a
            key={iso}
            href={`#gun-${iso}`}
            className="cal-c cal-c-has"
            aria-label={`${DAY_LONG_FMT.format(isoDate(iso))}: ${list.length} cilt`}
            title={list.map((v) => volumeName(v.seriesTitle, v.number, v.label)).join("\n")}
          >
            <span className="cal-c-h">
              {num}
              <span className="cal-c-n">{list.length}<i> cilt</i></span>
            </span>
            <span className="cal-c-cv">
              {list.slice(0, 3).map((v, i) => (
                <span key={v.id}>
                  <Cover title={v.seriesTitle} number={v.number} url={v.coverUrl} small compact sizes="64px" />
                  {i === 2 && more > 0 && <em>+{more}</em>}
                </span>
              ))}
              {list.length === 1 && <small>{volumeName(list[0].seriesTitle, list[0].number, list[0].label)}</small>}
            </span>
          </a>
        );
      })}
    </div>
  );

  return (
    <div>
      {isPending && <div className="fixed inset-x-0 top-0 z-50 h-1 bg-[var(--mag-yellow)]" aria-hidden />}

      {/* ÜST MAVİ KÂĞIT BANDI — sade başlık + sekmeler tek satırda */}
      <PageHero
        tone="bu"
        className="cal-hero"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Çıkış Takvimi" }]}
        title={tab === "onsiparis" ? "Ön Sipariş & Yakında" : "Manga Çıkış Takvimi"}
        subtitle={
          tab === "onsiparis"
            ? "Yayınevi ve mağaza listelerinden otomatik yakalanan ön sipariş ve gelecek tarihli ciltler."
            : "Türkçe manga ciltlerinin çıkış günleri, fiyatları ve takip ettiğin serilerin yeni ciltleri."
        }
        actions={
          <div className="mag-tabs max-w-full" role="tablist" aria-label="Takvim görünümü">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "ay"}
              onClick={() => switchTab("ay")}
              className={`tab text-xs sm:text-sm ${tab === "ay" ? "tab-on" : ""}`}
            >
              Aylık Takvim
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "onsiparis"}
              onClick={() => switchTab("onsiparis")}
              className={`tab text-xs sm:text-sm ${tab === "onsiparis" ? "tab-on" : ""}`}
            >
              Ön Siparişler ({preorders.length})
            </button>
            {loggedIn ? (
              <button
                type="button"
                role="tab"
                aria-selected={tab === "benim"}
                onClick={() => switchTab("benim")}
                className={`tab text-xs sm:text-sm ${tab === "benim" ? "tab-on" : ""}`}
              >
                Takip Ettiklerim
              </button>
            ) : (
              <Link href={`/giris?don=${encodeURIComponent("/takvim?benim=1")}`} className="tab text-xs sm:text-sm">
                Takip Ettiklerim
              </Link>
            )}
          </div>
        }
      />

      <PageBand tone="wh">
        {tab === "onsiparis" ? (
          preorders.length === 0 ? (
            <div className="mag-panel p-8 text-center text-sm text-muted">
              Şu anda mağazalarda açık ön sipariş kaydı bulunmuyor. Yeni ön sipariş açıldığında burada otomatik listelenir.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {preorders.map((v, i) => (
                <MangaCard key={v.id} v={v} eager={i < 6} />
              ))}
            </div>
          )
        ) : (
          <div className="space-y-5">
            {monthNav}

            {items.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
                <p className="mr-auto text-sm" aria-live="polite">
                  <b>{days.length}</b> günde <b>{filtered.length}</b> cilt
                  {priced.length > 0 && <>, toplam <b>{formatPrice(totalBudget)}</b></>}
                  {hasFilter && (
                    <button type="button" onClick={clearFilters} className="ml-3 font-extrabold text-accent2 underline underline-offset-2">
                      Filtreyi temizle
                    </button>
                  )}
                </p>
                <div className="flex w-full gap-2 sm:w-auto">
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Bu ayda seri ara"
                    aria-label="Bu ayda seri veya yayınevi ara"
                    className="mag-input min-w-0 flex-1 sm:w-56 sm:flex-none"
                  />
                  {publishers.length > 1 && (
                    <select
                      aria-label="Yayınevi filtresi"
                      value={publisher}
                      onChange={(e) => setPublisher(e.target.value)}
                      className="mag-select min-w-0 flex-1 cursor-pointer sm:w-52 sm:flex-none"
                    >
                      <option value="Tümü">Tüm yayınevleri</option>
                      {publishers.map(([name, cnt]) => (
                        <option key={name} value={name}>{name} ({cnt})</option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            )}

            {days.length === 0 ? (
              <div className="mag-panel p-8 text-center text-sm text-muted">
                <p>
                  {items.length > 0
                    ? "Filtreye uyan manga çıkışı yok."
                    : tab === "benim"
                      ? "Bu ay takip ettiğin serilerden yeni cilt kaydı yok."
                      : "Bu ay için kayıtlı yeni manga çıkışı bulunamadı."}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2 text-xs">
                  {items.length > 0 ? (
                    <button type="button" onClick={clearFilters} className="btn-primary text-xs">
                      Filtreleri temizle
                    </button>
                  ) : (
                    <>
                      <button type="button" onClick={() => navigate(prev.iso)} className="glass-btn text-xs capitalize">
                        ← {prev.label} ({monthCounts[prev.iso] ?? 0})
                      </button>
                      <button type="button" onClick={() => navigate(next.iso)} className="glass-btn text-xs capitalize">
                        {next.label} ({monthCounts[next.iso] ?? 0}) →
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <>
                {wall}

                {/* Gün gün liste: tarih solda (telefonda üstte) ciltler boyunca sabit kalır */}
                <div className="cal-agenda">
                  {days.map(([date, list]) => {
                    const d = isoDate(date);
                    const rel = relativeDay(date, todayIso);
                    return (
                      <section key={date} id={`gun-${date}`} aria-labelledby={`gun-b-${date}`} className="cal-day">
                        <header className={date === todayIso ? "cal-day-today" : undefined}>
                          <h3 id={`gun-b-${date}`}>
                            <time dateTime={date}>
                              <b>{d.getUTCDate()}</b>
                              <span>{MONTH_NAME_FMT.format(d)}<small>{WEEKDAY_FMT.format(d)}</small></span>
                            </time>
                          </h3>
                          <p>{list.length} cilt{rel && <span>{rel}</span>}</p>
                        </header>
                        <ul>
                          {list.map((v) => (
                            <li key={v.id}>
                              <Link href={`/manga/${v.slug}`} prefetch={false} className="cal-it">
                                <span className="cal-it-cv">
                                  <Cover title={v.seriesTitle} number={v.number} url={v.coverUrl} small compact sizes="84px" />
                                </span>
                                <span className="cal-it-tx">
                                  <b className="line-clamp-3">{volumeName(v.seriesTitle, v.number, v.label)}</b>
                                  <span className="mag-sm">{v.publisher}</span>
                                  {(v.isPreorder || v.followed) && (
                                    <span className="flex flex-wrap gap-1.5">
                                      {v.isPreorder && <span className="mag-badge mag-badge-preorder">Ön sipariş</span>}
                                      {v.followed && <span className="mag-badge mag-badge-ok">Takibinde</span>}
                                    </span>
                                  )}
                                  <span className="cal-it-p">
                                    {v.price !== null ? <span className="mag-price">{formatPrice(v.price)}</span> : v.upcoming ? "Yakında" : "Stokta yok"}
                                  </span>
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </section>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </PageBand>
    </div>
  );
}
