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
const SHORT_FMT = new Intl.DateTimeFormat("tr-TR", { month: "short", timeZone: "UTC" });
const DAY_LONG_FMT = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "long", timeZone: "UTC" });
const DAY_SHORT_FMT = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" });

const WEEKDAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"] as const;

function shiftMonth(y: number, m: number, delta: number) {
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return {
    y: dt.getUTCFullYear(),
    m: dt.getUTCMonth() + 1,
    iso: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`,
    label: MONTH_FMT.format(dt),
    short: SHORT_FMT.format(dt),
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

type TabMode = "ay" | "onsiparis" | "benim";
type ViewMode = "grid" | "list";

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
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [publisher, setPublisher] = useState<string>("Tümü");
  const [query, setQuery] = useState<string>("");
  const [view, setView] = useState<ViewMode>("list");
  const [showGrid, setShowGrid] = useState<boolean>(true);

  const cur = shiftMonth(year, month, 0);
  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const quickMonths = [-3, -2, -1, 0, 1, 2].map((d) => shiftMonth(year, month, d));

  const navigate = (iso?: string, nextTab: TabMode = tab) => {
    const p = new URLSearchParams();
    if (iso) p.set("ay", iso);
    if (nextTab === "benim" && loggedIn) p.set("benim", "1");
    if (nextTab === "onsiparis") p.set("sekme", "onsiparis");
    const qs = p.toString();
    setSelectedDay(null);
    setPublisher("Tümü");
    startTransition(() => {
      router.push(qs ? `/takvim?${qs}` : "/takvim");
    });
  };

  const switchTab = (nextTab: TabMode) => {
    setTab(nextTab);
    setSelectedDay(null);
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

  const dayCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of items) {
      if (!it.releaseDate) continue;
      if (publisher !== "Tümü" && it.publisher !== publisher) continue;
      if (query.trim() && !fold(`${it.seriesTitle} ${it.publisher}`).includes(fold(query))) continue;
      map.set(it.releaseDate, (map.get(it.releaseDate) ?? 0) + 1);
    }
    return map;
  }, [items, publisher, query]);

  const activeDays = useMemo(() => [...dayCounts.entries()].sort((a, b) => a[0].localeCompare(b[0])), [dayCounts]);
  const gridCells = useMemo(() => buildMonthGrid(year, month), [year, month]);

  const filtered = useMemo(() => {
    const q = fold(query);
    return items.filter((it) => {
      if (selectedDay && it.releaseDate !== selectedDay) return false;
      if (publisher !== "Tümü" && it.publisher !== publisher) return false;
      if (q && !fold(`${it.seriesTitle} ${it.publisher} ${it.number}`).includes(q)) return false;
      return true;
    });
  }, [items, selectedDay, publisher, query]);

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const it of filtered) {
      const k = it.releaseDate ?? "Tarihsiz";
      map.set(k, [...(map.get(k) ?? []), it]);
    }
    return [...map.entries()];
  }, [filtered]);

  const priced = filtered.filter((i) => i.price !== null);
  const totalBudget = priced.reduce((sum, i) => sum + i.price!, 0);

  return (
    <div className="relative">
      {isPending && (
        <div className="fixed inset-x-0 top-0 z-50 h-1 bg-[var(--mag-yellow)]" aria-hidden />
      )}

      {/* ÜST MAVİ KÂĞIT BANDI (Ana sayfadaki takvim şeridiyle 1:1 uyumlu) */}
      <PageHero
        tone="bu"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Çıkış Takvimi" }]}
        title={
          tab === "onsiparis" ? (
            "Ön Sipariş & Yakında Çıkacaklar"
          ) : (
            <span className="capitalize">{cur.label}</span>
          )
        }
        subtitle={
          tab === "onsiparis" ? (
            "Yayınevi ve mağaza listelerinden otomatik yakalanan ön sipariş ve gelecek tarihli ciltler."
          ) : (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>{isPending ? "Yükleniyor…" : `${filtered.length} cilt`}</span>
              {priced.length > 0 && (
                <span>
                  · Tahmini toplam:{" "}
                  <b className="mag-price text-base">{formatPrice(totalBudget)}</b>
                </span>
              )}
            </span>
          )
        }
        actions={
          tab !== "onsiparis" ? (
            <nav aria-label="Ay değiştir" className="flex flex-wrap items-center gap-1.5">
              <button type="button" disabled={isPending} onClick={() => navigate(prev.iso)} className="glass-btn px-3 text-xs">
                ← {prev.short}
              </button>
              <button type="button" disabled={isPending} onClick={() => navigate(undefined)} className="glass-btn px-3 text-xs">
                Bu ay
              </button>
              <button type="button" disabled={isPending} onClick={() => navigate(next.iso)} className="glass-btn px-3 text-xs">
                {next.short} →
              </button>
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                className="glass-btn hidden px-3 text-xs md:inline-flex"
              >
                {showGrid ? "Izgarayı gizle" : "Izgarayı aç"}
              </button>
            </nav>
          ) : undefined
        }
      >
        {/* Ana sekmeler */}
        <div className="mag-tabs pt-1" role="tablist" aria-label="Takvim görünümü">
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

        {/* 6 aylık hızlı şerit */}
        {tab !== "onsiparis" && (
          <div className="mag-tabs border-t-2 border-current/25 pt-3">
            {quickMonths.map((qm) => {
              const isCur = qm.iso === cur.iso;
              const cnt = monthCounts[qm.iso] ?? 0;
              return (
                <button
                  key={qm.iso}
                  type="button"
                  disabled={isPending}
                  aria-current={isCur ? "date" : undefined}
                  onClick={() => navigate(qm.iso)}
                  className={`tab min-h-9 gap-1.5 text-xs capitalize ${isCur ? "tab-on" : ""}`}
                >
                  <span>{qm.label}</span>
                  <span className="opacity-75">({cnt})</span>
                </button>
              );
            })}
          </div>
        )}
      </PageHero>

      {/* GÖVDE BANDI */}
      <PageBand tone="wh" innerClassName="space-y-6">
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
          <>
            {/* MASAÜSTÜ ETKİLEŞİMLİ AYLIK TAKVİM IZGARASI */}
            {showGrid && (
              <section aria-label="Aylık gün seçici" className="mag-panel hidden p-4 md:block">
                <div className="grid grid-cols-7 border-b-2 border-[var(--mag-border)] pb-2 text-center text-xs font-extrabold tracking-wide uppercase">
                  {WEEKDAYS.map((w) => (
                    <div key={w}>{w}</div>
                  ))}
                </div>
                <div className="mt-2 grid grid-cols-7 gap-1.5">
                  {gridCells.map((iso, idx) => {
                    if (!iso) return <div key={`e-${idx}`} className="h-14 border border-line/50 bg-bg/40" />;
                    const cnt = dayCounts.get(iso) ?? 0;
                    const dayNum = Number(iso.slice(8, 10));
                    const isToday = iso === todayIso;
                    const isSel = selectedDay === iso;
                    return (
                      <button
                        key={iso}
                        type="button"
                        disabled={cnt === 0}
                        onClick={() => setSelectedDay(isSel ? null : iso)}
                        className={`flex h-14 flex-col items-center justify-center border-2 text-xs transition-colors ${
                          isSel
                            ? "cursor-pointer border-[var(--c-accent)] bg-accent font-extrabold text-on-accent"
                            : cnt > 0
                              ? "cursor-pointer border-[var(--mag-border)] bg-card text-ink hover:bg-[var(--mag-bu-bg)] hover:text-[var(--mag-bu-ink)]"
                              : "cursor-default border-line/60 bg-bg text-muted/45"
                        } ${isToday && !isSel ? "!border-[var(--mag-cover-bg)] !bg-[var(--mag-yl-bg)] !text-[var(--mag-yl-ink)]" : ""}`}
                      >
                        <span className="font-display text-sm leading-none">{dayNum}</span>
                        {cnt > 0 && (
                          <span className="mt-1 text-[10px] font-extrabold leading-tight opacity-85">
                            {cnt} cilt
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* MOBİL YATAY GÜN SEÇİCİ ŞERİDİ */}
            {activeDays.length > 0 && (
              <div className="mag-tabs md:hidden">
                <button
                  type="button"
                  onClick={() => setSelectedDay(null)}
                  className={`tab text-xs ${selectedDay === null ? "tab-on" : ""}`}
                >
                  Tüm ay ({items.length})
                </button>
                {activeDays.map(([iso, cnt]) => {
                  const isSel = selectedDay === iso;
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => setSelectedDay(isSel ? null : iso)}
                      className={`tab text-xs ${isSel ? "tab-on" : ""}`}
                    >
                      {DAY_SHORT_FMT.format(new Date(`${iso}T00:00:00Z`))} ({cnt})
                    </button>
                  );
                })}
              </div>
            )}

            {/* FİLTRE & GÖRÜNÜM ÇUBUĞU */}
            {items.length > 0 && (
              <div className="mag-panel flex flex-col gap-2.5 p-3.5 sm:flex-row sm:flex-wrap sm:items-center">
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Bu ayda seri veya yayınevi ara…"
                  aria-label="Bu ayda manga ara"
                  className="mag-input w-full sm:min-w-52 sm:flex-1"
                />
                {publishers.length > 1 && (
                  <select
                    aria-label="Yayınevi filtresi"
                    value={publisher}
                    onChange={(e) => { setPublisher(e.target.value); setSelectedDay(null); }}
                    className="mag-select w-full cursor-pointer sm:w-auto"
                  >
                    <option value="Tümü">Tüm yayınevleri ({items.length})</option>
                    {publishers.map(([name, cnt]) => (
                      <option key={name} value={name}>{name} ({cnt})</option>
                    ))}
                  </select>
                )}
                <div className="flex items-center justify-between gap-2 sm:ml-auto">
                  {selectedDay && (
                    <button
                      type="button"
                      onClick={() => setSelectedDay(null)}
                      className="glass-btn px-3 text-xs text-accent2"
                    >
                      {DAY_SHORT_FMT.format(new Date(`${selectedDay}T00:00:00Z`))} ✕
                    </button>
                  )}
                  <div className="flex gap-1" role="group" aria-label="Görünüm biçimi">
                    <button
                      type="button"
                      onClick={() => setView("list")}
                      aria-pressed={view === "list"}
                      className={`tab text-xs ${view === "list" ? "tab-on" : ""}`}
                    >
                      Liste
                    </button>
                    <button
                      type="button"
                      onClick={() => setView("grid")}
                      aria-pressed={view === "grid"}
                      className={`tab text-xs ${view === "grid" ? "tab-on" : ""}`}
                    >
                      Kart
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ÇIKIŞ LİSTESİ / KARTLARI */}
            {!byDay.length ? (
              <div className="mag-panel p-8 text-center text-sm text-muted">
                <p>
                  {items.length > 0
                    ? "Seçili gün veya filtreye uyan manga çıkışı yok."
                    : tab === "benim"
                      ? "Bu ay takip ettiğin serilerden yeni cilt kaydı yok."
                      : "Bu ay için kayıtlı yeni manga çıkışı bulunamadı."}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2 text-xs">
                  {items.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => { setSelectedDay(null); setPublisher("Tümü"); setQuery(""); }}
                      className="btn-primary text-xs"
                    >
                      Filtreleri temizle
                    </button>
                  ) : (
                    <>
                      <button type="button" onClick={() => navigate(prev.iso)} className="glass-btn text-xs">
                        ← {prev.label} ({monthCounts[prev.iso] ?? 0})
                      </button>
                      <button type="button" onClick={() => navigate(next.iso)} className="glass-btn text-xs">
                        {next.label} ({monthCounts[next.iso] ?? 0}) →
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-8">
                {byDay.map(([date, list]) => (
                  <section key={date} className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="flex flex-wrap items-center gap-2.5 font-display text-lg sm:text-xl">
                        <time dateTime={date}>
                          {date === "Tarihsiz" ? "Tarih bekleniyor" : DAY_LONG_FMT.format(new Date(`${date}T00:00:00Z`))}
                        </time>
                        <span className="mag-badge mag-badge-info font-sans">{list.length} cilt</span>
                      </h2>
                    </div>

                    {view === "list" ? (
                      <ul className="mag-toc mag-toc-grid">
                        {list.map((v) => (
                          <li key={v.id}>
                            <Link href={`/manga/${v.slug}`} prefetch={false}>
                              <span className="mag-th">
                                <Cover
                                  title={v.seriesTitle}
                                  number={v.number}
                                  url={v.coverUrl}
                                  small
                                  compact
                                  fillContainer
                                  objectPosition="50% 25%"
                                  sizes="54px"
                                />
                              </span>
                              <span className="min-w-0">
                                <b className="line-clamp-2">{volumeName(v.seriesTitle, v.number, v.label)}</b>
                                <span className="mag-sm mt-0.5 flex flex-wrap items-center gap-1.5">
                                  <span>
                                    {v.publisher}
                                    {v.store ? ` · ${v.store}` : ""}
                                  </span>
                                  {v.isPreorder && <span className="mag-badge mag-badge-preorder">Ön Sipariş</span>}
                                  {v.followed && <span className="mag-badge mag-badge-ok">Takibinde</span>}
                                </span>
                              </span>
                              <span className="mag-pp">
                                {v.price !== null ? formatPrice(v.price) : v.upcoming ? "Yakında" : "Stok yok"}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                        {list.map((v) => (
                          <MangaCard key={v.id} v={v} />
                        ))}
                      </div>
                    )}
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </PageBand>
    </div>
  );
}
