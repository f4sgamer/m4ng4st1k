"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import type { CalendarItem, VolumeCard } from "@/db/queries";
import { fold, formatPrice, volumeName } from "@/lib/text";
import { Cover } from "./Cover";

const MONTH_FMT = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" });
const SHORT_FMT = new Intl.DateTimeFormat("tr-TR", { month: "short", timeZone: "UTC" });
const DAY_LONG_FMT = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "long", timeZone: "UTC" });
const DAY_SHORT_FMT = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" });
const FULL_SHORT_FMT = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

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

  // Seçili aydaki yayınevleri ve adetleri
  const publishers = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of items) map.set(it.publisher, (map.get(it.publisher) ?? 0) + 1);
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [items]);

  // Gün bazında gruplama (filtre öncesi takvim ızgarası için)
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
    <div className="space-y-4 sm:space-y-5">
      {/* ÜST KONTROL PANELİ: Sekmeler + Ay Değiştirici + Yüklenme Göstergesi */}
      <section className="glass-strong relative overflow-hidden p-4 sm:p-5">
        {isPending && (
          <div className="absolute inset-x-0 top-0 h-1 overflow-hidden bg-accent2/20" aria-hidden>
            <div className="h-full w-1/2 animate-pulse bg-accent2" />
          </div>
        )}

        {/* 1. Üst Sekmeler: Takvim | Ön Siparişler (ayrı sekme!) | Takip Ettiklerim */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Takvim görünümü">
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

          {tab !== "onsiparis" && (
            <nav aria-label="Ay değiştir" className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isPending}
                onClick={() => navigate(prev.iso)}
                className="glass-btn rounded-full px-3 py-1 text-xs"
              >
                ← {prev.short}
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => navigate(undefined)}
                className="glass-btn rounded-full px-3 py-1 text-xs"
              >
                Bu ay
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => navigate(next.iso)}
                className="glass-btn rounded-full px-3 py-1 text-xs"
              >
                {next.short} →
              </button>
            </nav>
          )}
        </div>

        {/* 2. Seçili Başlık & Aylık Hızlı Şerit (her aydaki cilt sayısıyla birlikte) */}
        {tab !== "onsiparis" ? (
          <>
            <div className="mt-3.5 flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="page-title capitalize">{cur.label}</h1>
                <span className="glass-pill px-2.5 py-0.5 text-xs font-bold text-ink">
                  {isPending ? "Yükleniyor…" : `${filtered.length} cilt`}
                </span>
                {priced.length > 0 && (
                  <span className="text-xs text-muted">
                    Tahmini toplam: <b className="font-mono text-price">{formatPrice(totalBudget)}</b>
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                className="glass-btn hidden rounded-full px-3 py-1 text-xs md:inline-flex"
              >
                {showGrid ? "Takvim ızgarasını gizle" : "Takvim ızgarasını aç"}
              </button>
            </div>

            <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto border-t border-line pt-3">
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
                    className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold capitalize transition-all ${
                      isCur
                        ? "bg-accent text-on-accent shadow-sm"
                        : "glass-btn py-1 text-muted hover:text-ink"
                    }`}
                  >
                    <span>{qm.label}</span>
                    <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${isCur ? "bg-black/20 text-on-accent" : "bg-bg/70 text-muted"}`}>
                      {cnt}
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <div className="mt-3.5">
            <h1 className="page-title">Ön Sipariş &amp; Yakında Çıkacak Mangalar</h1>
            <p className="mt-1 text-xs text-muted sm:text-sm">
              Yayınevi ve mağaza listelerinden otomatik yakalanan ön sipariş ve gelecek tarihli ciltler.
            </p>
          </div>
        )}
      </section>

      {/* SEKME 2: ÖN SİPARİŞLER (sadece kullanıcı sekmesine tıkladığında görünür) */}
      {tab === "onsiparis" ? (
        preorders.length === 0 ? (
          <div className="glass p-8 text-center text-sm text-muted">
            Şu anda mağazalarda açık ön sipariş kaydı bulunmuyor. Yeni ön sipariş açıldığında burada otomatik listelenir.
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {preorders.map((v) => (
              <li key={v.id}>
                <Link href={`/manga/${v.slug}`} prefetch={false} className="glass-card group flex h-full flex-col p-2.5">
                  <div className="relative overflow-hidden rounded-xl">
                    <Cover title={v.seriesTitle} number={v.number} url={v.coverUrl} small sizes="(max-width: 640px) 45vw, 180px" out={v.price === null} borrowed={v.borrowed} />
                    <span className="absolute top-1.5 left-1.5 rounded-full bg-amber-400/95 px-2 py-0.5 text-[10px] font-bold text-stone-950">
                      Ön Sipariş
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 px-0.5 text-sm leading-tight font-semibold group-hover:text-accent2">
                    {volumeName(v.seriesTitle, v.number, v.label)}
                  </p>
                  <p className="px-0.5 text-xs text-muted">{v.publisher}</p>
                  {v.releaseDate && (
                    <p className="px-0.5 text-[11px] font-semibold text-accent2">
                      {FULL_SHORT_FMT.format(new Date(`${v.releaseDate}T00:00:00Z`))}
                    </p>
                  )}
                  <p className="mt-auto px-0.5 pt-2 font-mono text-base font-bold text-price">
                    {v.price !== null ? formatPrice(v.price) : "Fiyat bekleniyor"}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : (
        <>
          {/* MASAÜSTÜ ETKİLEŞİMLİ AYLIK TAKVİM IZGARASI (Pzt–Paz) */}
          {showGrid && (
            <section aria-label="Aylık gün seçici" className="glass hidden p-4 md:block">
              <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold tracking-wide text-muted uppercase">
                {WEEKDAYS.map((w) => <div key={w} className="py-1">{w}</div>)}
              </div>
              <div className="mt-1 grid grid-cols-7 gap-1.5">
                {gridCells.map((iso, idx) => {
                  if (!iso) return <div key={`e-${idx}`} className="h-12 rounded-xl bg-bg/25" />;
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
                      className={`flex h-12 flex-col items-center justify-center rounded-xl border text-xs transition-all ${
                        isSel
                          ? "cursor-pointer border-accent bg-accent font-bold text-on-accent shadow-sm"
                          : cnt > 0
                            ? "cursor-pointer border-line bg-bg/65 text-ink hover:border-accent2 hover:bg-bg"
                            : "cursor-default border-transparent bg-bg/20 text-muted/45"
                      } ${isToday && !isSel ? "ring-2 ring-accent2/70" : ""}`}
                    >
                      <span className="leading-none font-semibold">{dayNum}</span>
                      {cnt > 0 && (
                        <span className={`mt-1 rounded-full px-1.5 py-0.2 text-[10px] font-bold leading-tight ${
                          isSel ? "bg-black/20 text-on-accent" : "bg-accent2/18 text-accent2"
                        }`}>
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
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5 md:hidden">
              <button
                type="button"
                onClick={() => setSelectedDay(null)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
                  selectedDay === null ? "bg-accent text-on-accent" : "glass-btn"
                }`}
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
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
                      isSel ? "bg-accent text-on-accent" : "glass-btn"
                    }`}
                  >
                    {DAY_SHORT_FMT.format(new Date(`${iso}T00:00:00Z`))} · {cnt}
                  </button>
                );
              })}
            </div>
          )}

          {/* FİLTRE & GÖRÜNÜM ÇUBUĞU (Yayınevi + Arama + Kompakt Liste / Kart) */}
          {items.length > 0 && (
            <div className="glass flex flex-wrap items-center gap-2.5 p-3 sm:px-4">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Bu ayda seri veya yayınevi ara…"
                aria-label="Bu ayda manga ara"
                className="min-w-44 flex-1 rounded-full border border-line bg-bg/70 px-3.5 py-1.5 text-xs placeholder:text-muted focus:border-accent2 focus:outline-none sm:text-sm"
              />
              {publishers.length > 1 && (
                <select
                  aria-label="Yayınevi filtresi"
                  value={publisher}
                  onChange={(e) => { setPublisher(e.target.value); setSelectedDay(null); }}
                  className="rounded-full border border-line bg-bg px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="Tümü">Tüm yayınevleri ({items.length})</option>
                  {publishers.map(([name, cnt]) => (
                    <option key={name} value={name}>{name} ({cnt})</option>
                  ))}
                </select>
              )}
              {selectedDay && (
                <button
                  type="button"
                  onClick={() => setSelectedDay(null)}
                  className="glass-btn rounded-full px-3 py-1.5 text-xs text-accent2"
                >
                  {DAY_SHORT_FMT.format(new Date(`${selectedDay}T00:00:00Z`))} ✕
                </button>
              )}
              <div className="ml-auto flex items-center gap-1 rounded-full border border-line bg-bg/60 p-0.5" role="group" aria-label="Görünüm biçimi">
                <button
                  type="button"
                  onClick={() => setView("list")}
                  aria-pressed={view === "list"}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${view === "list" ? "bg-accent text-on-accent" : "text-muted hover:text-ink"}`}
                >
                  Liste
                </button>
                <button
                  type="button"
                  onClick={() => setView("grid")}
                  aria-pressed={view === "grid"}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${view === "grid" ? "bg-accent text-on-accent" : "text-muted hover:text-ink"}`}
                >
                  Kart
                </button>
              </div>
            </div>
          )}

          {/* ÇIKIŞ LİSTESİ / KARTLARI */}
          {!byDay.length ? (
            <div className="glass p-8 text-center text-sm text-muted">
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
                    className="glass-btn rounded-full px-4 py-1.5"
                  >
                    Filtreleri temizle
                  </button>
                ) : (
                  <>
                    <button type="button" onClick={() => navigate(prev.iso)} className="glass-btn rounded-full px-4 py-1.5">
                      ← {prev.label} ({monthCounts[prev.iso] ?? 0})
                    </button>
                    <button type="button" onClick={() => navigate(next.iso)} className="glass-btn rounded-full px-4 py-1.5">
                      {next.label} ({monthCounts[next.iso] ?? 0}) →
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {byDay.map(([date, list]) => (
                <section key={date} className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-1.5">
                    <h2 className="flex flex-wrap items-center gap-2 font-display text-base font-bold sm:text-lg">
                      <time dateTime={date}>
                        {date === "Tarihsiz" ? "Tarih bekleniyor" : DAY_LONG_FMT.format(new Date(`${date}T00:00:00Z`))}
                      </time>
                      <span className="glass-pill px-2 py-0.2 text-[11px] font-semibold text-muted">{list.length} cilt</span>
                    </h2>
                  </div>

                  {view === "list" ? (
                    <ul className="grid gap-2 md:grid-cols-2">
                      {list.map((v) => (
                        <li key={v.id}>
                          <Link
                            href={`/manga/${v.slug}`}
                            prefetch={false}
                            className="glass-card group flex items-center gap-3 p-2.5 sm:p-3"
                          >
                            <div className="w-12 shrink-0 overflow-hidden rounded-lg sm:w-14">
                              <Cover title={v.seriesTitle} number={v.number} url={v.coverUrl} small sizes="56px" out={v.price === null} borrowed={v.borrowed} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="truncate text-sm font-bold text-ink group-hover:text-accent2">
                                  {volumeName(v.seriesTitle, v.number, v.label)}
                                </p>
                                {v.isPreorder && (
                                  <span className="rounded-full bg-amber-400/95 px-2 py-0.5 text-[10px] font-bold text-stone-950">
                                    Ön Sipariş
                                  </span>
                                )}
                                {v.followed && (
                                  <span className="rounded-full bg-emerald-600/15 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                                    Takibinde
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 truncate text-xs text-muted">
                                {v.publisher}
                                {v.store ? ` · En ucuz: ${v.store}` : ""}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              {v.price !== null ? (
                                <p className="font-mono text-sm font-bold text-price sm:text-base">{formatPrice(v.price)}</p>
                              ) : (
                                <p className="text-[11px] text-muted">{v.upcoming ? "Yakında" : "Stok yok"}</p>
                              )}
                              <span className="text-[11px] font-semibold text-accent2">İncele ›</span>
                            </div>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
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
                              <p className="mt-auto px-0.5 pt-2 text-xs text-muted">{v.upcoming ? "Yakında" : "Stokta yok"}</p>
                            )}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
