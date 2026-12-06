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
const DAY_CARD_FMT = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", weekday: "short", timeZone: "UTC" });
const WEEKDAY_FMT = new Intl.DateTimeFormat("tr-TR", { weekday: "short", timeZone: "UTC" });

const WEEKDAYS = ["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pz"] as const;
const DAY_MS = 86_400_000;

const isoDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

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
  const [view, setView] = useState<ViewMode>("grid");
  const [mobileGrid, setMobileGrid] = useState<boolean>(false);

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

  // Yayınevi + arama filtresine uyan ciltler (gün seçiminden bağımsız) → takvim hücre sayıları
  const baseFiltered = useMemo(() => {
    const q = fold(query.trim());
    return items.filter((it) => {
      if (publisher !== "Tümü" && it.publisher !== publisher) return false;
      if (q && !fold(`${it.seriesTitle} ${it.publisher} ${it.number}`).includes(q)) return false;
      return true;
    });
  }, [items, publisher, query]);

  const dayItems = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const it of baseFiltered) {
      if (!it.releaseDate) continue;
      map.set(it.releaseDate, [...(map.get(it.releaseDate) ?? []), it]);
    }
    return map;
  }, [baseFiltered]);

  const activeDays = useMemo(() => [...dayItems.keys()].sort(), [dayItems]);
  const gridCells = useMemo(() => buildMonthGrid(year, month), [year, month]);

  const filtered = useMemo(
    () => (selectedDay ? baseFiltered.filter((it) => it.releaseDate === selectedDay) : baseFiltered),
    [baseFiltered, selectedDay],
  );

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
  const hasFilter = Boolean(selectedDay || publisher !== "Tümü" || query.trim());

  const pickDay = (iso: string) => setSelectedDay((d) => (d === iso ? null : iso));
  const clearFilters = () => {
    setSelectedDay(null);
    setPublisher("Tümü");
    setQuery("");
  };

  /** Kompakt aylık ızgara (masaüstü kenar çubuğu & mobil açılır). */
  const miniGrid = (
    <div className="cal-mini" role="group" aria-label={`${cur.label} çıkış günleri`}>
      <div className="cal-wd" aria-hidden>
        {WEEKDAYS.map((w, i) => (
          <span key={w} className={i >= 5 ? "cal-we" : undefined}>{w}</span>
        ))}
      </div>
      <div className="cal-days">
        {gridCells.map((iso, idx) => {
          if (!iso) return <span key={`e-${idx}`} aria-hidden />;
          const list = dayItems.get(iso);
          const cnt = list?.length ?? 0;
          const dayNum = Number(iso.slice(8, 10));
          const cls = [
            "cal-d",
            cnt > 0 ? "cal-has" : "",
            iso === todayIso ? "cal-today" : "",
            selectedDay === iso ? "cal-sel" : "",
            iso < todayIso ? "cal-past" : "",
          ].join(" ");
          return (
            <button
              key={iso}
              type="button"
              disabled={cnt === 0}
              aria-pressed={selectedDay === iso}
              aria-label={`${DAY_LONG_FMT.format(isoDate(iso))}: ${cnt ? `${cnt} cilt` : "çıkış yok"}`}
              title={list ? list.map((v) => volumeName(v.seriesTitle, v.number, v.label)).join("\n") : undefined}
              onClick={() => pickDay(iso)}
              className={cls}
            >
              <span>{dayNum}</span>
              {cnt > 1 && <i className="cal-n">{cnt}</i>}
            </button>
          );
        })}
      </div>
    </div>
  );

  const monthNav = (
    <div className="flex items-center justify-between gap-2">
      <button
        type="button"
        disabled={isPending}
        onClick={() => navigate(prev.iso)}
        aria-label={`Önceki ay: ${prev.label}`}
        className="cal-arrow"
      >
        ‹
      </button>
      <div className="min-w-0 text-center leading-tight">
        <div className="font-display text-lg capitalize">{cur.label}</div>
        {!isThisMonth && (
          <button
            type="button"
            disabled={isPending}
            onClick={() => navigate(undefined)}
            className="text-[11px] font-extrabold underline underline-offset-2 opacity-80 hover:opacity-100"
          >
            Bugüne dön
          </button>
        )}
      </div>
      <button
        type="button"
        disabled={isPending}
        onClick={() => navigate(next.iso)}
        aria-label={`Sonraki ay: ${next.label}`}
        className="cal-arrow"
      >
        ›
      </button>
    </div>
  );

  return (
    <div className="relative">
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
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 md:grid-cols-[264px_minmax(0,1fr)] md:gap-7 lg:grid-cols-[288px_minmax(0,1fr)] lg:gap-9">
            {/* KENAR ÇUBUĞU: mini takvim + ay şeridi + yayınevleri */}
            <aside className="cal-side min-w-0 space-y-4" aria-label="Takvim gezgini">
              <section className="mag-panel p-3.5">
                {monthNav}

                {/* Masaüstü: her zaman açık kompakt ızgara */}
                <div className="mt-3 hidden md:block">{miniGrid}</div>

                {/* Mobil: tek satırlık çıkış günü şeridi + isteğe bağlı ızgara */}
                <div className="mt-3 md:hidden">
                  {mobileGrid ? (
                    miniGrid
                  ) : activeDays.length > 0 ? (
                    <div className="mag-tabs -mx-1 px-1">
                      {activeDays.map((iso) => {
                        const isSel = selectedDay === iso;
                        const d = isoDate(iso);
                        return (
                          <button
                            key={iso}
                            type="button"
                            onClick={() => pickDay(iso)}
                            aria-pressed={isSel}
                            className={`cal-chip ${isSel ? "cal-chip-on" : ""} ${iso === todayIso ? "cal-chip-today" : ""}`}
                          >
                            <small>{WEEKDAY_FMT.format(d)}</small>
                            <b>{d.getUTCDate()}</b>
                            <small className="cal-chip-n">{dayItems.get(iso)?.length} cilt</small>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="py-1 text-center text-xs text-muted">Bu ay çıkış günü yok.</p>
                  )}
                  <button
                    type="button"
                    onClick={() => setMobileGrid((v) => !v)}
                    aria-expanded={mobileGrid}
                    className="mt-2 w-full text-center text-xs font-extrabold underline underline-offset-2 opacity-80"
                  >
                    {mobileGrid ? "Takvimi kapat" : "Tüm ayı takvimde gör"}
                  </button>
                </div>

                {/* Özet */}
                <div className="mt-3 flex items-center justify-between gap-2 border-t-2 border-[var(--mag-border)] pt-2.5 text-xs">
                  <span>
                    <b className="text-sm">{isPending ? "…" : filtered.length}</b> cilt
                    {priced.length > 0 && (
                      <>
                        {" · "}
                        <b className="mag-price text-sm">{formatPrice(totalBudget)}</b>
                      </>
                    )}
                  </span>
                  {hasFilter ? (
                    <button type="button" onClick={clearFilters} className="font-extrabold text-accent2 hover:underline">
                      Filtreyi temizle ✕
                    </button>
                  ) : (
                    <span className="hidden items-center gap-3 text-[11px] text-muted md:flex">
                      <span className="inline-flex items-center gap-1"><i className="cal-key cal-key-has" />Çıkış</span>
                      <span className="inline-flex items-center gap-1"><i className="cal-key cal-key-today" />Bugün</span>
                    </span>
                  )}
                </div>
              </section>

              {/* Ay şeridi (masaüstü) */}
              <section className="mag-panel hidden p-3 md:block" aria-label="Aylar">
                <h2 className="mb-2 text-[11px] font-extrabold tracking-wide uppercase opacity-75">Aylara göre çıkış</h2>
                <div className="grid grid-cols-3 gap-1.5">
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
                        title={qm.label}
                        onClick={() => navigate(qm.iso)}
                        className={`cal-month ${isCur ? "cal-month-on" : ""} ${cnt === 0 ? "opacity-55" : ""}`}
                      >
                        <span className="capitalize">{qm.short}{qm.y !== year ? ` '${String(qm.y).slice(2)}` : ""}</span>
                        <b>{cnt}</b>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Yayınevi filtresi (masaüstü) */}
              {publishers.length > 1 && (
                <section className="mag-panel hidden p-3 md:block" aria-label="Yayınevleri">
                  <h2 className="mb-2 text-[11px] font-extrabold tracking-wide uppercase opacity-75">Yayınevi</h2>
                  <div className="flex flex-wrap gap-1.5">
                    {[["Tümü", items.length] as const, ...publishers].map(([name, cnt]) => (
                      <button
                        key={name}
                        type="button"
                        aria-pressed={publisher === name}
                        onClick={() => { setPublisher(name); setSelectedDay(null); }}
                        className={`cal-pub ${publisher === name ? "cal-pub-on" : ""}`}
                      >
                        {name} <span className="opacity-70">{cnt}</span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </aside>

            {/* İÇERİK: araç çubuğu + gün gün çıkış ajandası */}
            <div className="min-w-0 space-y-5">
              {items.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Bu ayda seri veya yayınevi ara…"
                    aria-label="Bu ayda manga ara"
                    className="mag-input min-w-0 flex-1 basis-full sm:basis-60"
                  />
                  {publishers.length > 1 && (
                    <select
                      aria-label="Yayınevi filtresi"
                      value={publisher}
                      onChange={(e) => { setPublisher(e.target.value); setSelectedDay(null); }}
                      className="mag-select min-w-0 flex-1 cursor-pointer md:hidden"
                    >
                      <option value="Tümü">Tüm yayınevleri ({items.length})</option>
                      {publishers.map(([name, cnt]) => (
                        <option key={name} value={name}>{name} ({cnt})</option>
                      ))}
                    </select>
                  )}
                  <div className="flex shrink-0 gap-1" role="group" aria-label="Görünüm biçimi">
                    <button
                      type="button"
                      onClick={() => setView("grid")}
                      aria-pressed={view === "grid"}
                      className={`tab text-xs ${view === "grid" ? "tab-on" : ""}`}
                    >
                      Kart
                    </button>
                    <button
                      type="button"
                      onClick={() => setView("list")}
                      aria-pressed={view === "list"}
                      className={`tab text-xs ${view === "list" ? "tab-on" : ""}`}
                    >
                      Liste
                    </button>
                  </div>
                </div>
              )}

              {selectedDay && (
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-bold">{DAY_LONG_FMT.format(isoDate(selectedDay))} çıkışları</span>
                  <button type="button" onClick={() => setSelectedDay(null)} className="glass-btn min-h-8 px-2.5 text-xs">
                    Tüm ay ✕
                  </button>
                </div>
              )}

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
              ) : view === "grid" ? (
                <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                  {filtered.map((v, i) => {
                    const date = v.releaseDate;
                    const rel = date ? relativeDay(date, todayIso) : "Tarih bekleniyor";
                    return (
                      <div key={v.id} className="grid min-w-0 grid-rows-[auto_1fr]">
                        <time
                          dateTime={date ?? undefined}
                          className={`cal-cdate ${date === todayIso ? "cal-cdate-today" : date && date < todayIso ? "cal-cdate-past" : ""}`}
                        >
                          <b>{date ? DAY_CARD_FMT.format(isoDate(date)) : "Tarihsiz"}</b>
                          {rel && <span>{rel}</span>}
                        </time>
                        <MangaCard v={v} eager={i < 5} />
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-5">
                  {byDay.map(([date, list]) => {
                    const known = date !== "Tarihsiz";
                    const d = known ? isoDate(date) : null;
                    const rel = known ? relativeDay(date, todayIso) : "Tarih bekleniyor";
                    return (
                      <section
                        key={date}
                        aria-label={known ? DAY_LONG_FMT.format(d!) : "Tarih bekleniyor"}
                        className="cal-day"
                      >
                        <time
                          dateTime={known ? date : undefined}
                          className={`cal-tile ${date === todayIso ? "cal-tile-today" : known && date < todayIso ? "cal-tile-past" : ""}`}
                        >
                          {d ? (
                            <>
                              <small>{WEEKDAY_FMT.format(d)}</small>
                              <b>{d.getUTCDate()}</b>
                              <small>{SHORT_FMT.format(d)}</small>
                            </>
                          ) : (
                            <b>?</b>
                          )}
                        </time>

                        <div className="min-w-0">
                          <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                            {rel && (
                              <>
                                <span className="font-extrabold">{rel}</span>
                                <span className="opacity-60">·</span>
                              </>
                            )}
                            <span className="opacity-80">{list.length} cilt</span>
                          </div>

                          <ul className="mag-toc cal-toc">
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
                                        sizes="48px"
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
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </PageBand>
    </div>
  );
}
