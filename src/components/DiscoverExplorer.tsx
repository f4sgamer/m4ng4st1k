"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { CuratedSeries } from "@/db/queries";
import { formatPrice } from "@/lib/text";
import { Cover } from "./Cover";

type StatusFilter = "all" | "completed" | "ongoing" | "oneshot";
type SortMode = "popular" | "newest" | "total_asc" | "avg_asc" | "short" | "long";

const BUDGET_PRESETS = [
  { id: "any", label: "Tüm fiyatlar", min: null, max: null },
  { id: "u500", label: "500 TL altı", min: null, max: 500 },
  { id: "500-1000", label: "500 – 1.000 TL", min: 500, max: 1000 },
  { id: "1000-2500", label: "1.000 – 2.500 TL", min: 1000, max: 2500 },
  { id: "2500+", label: "2.500 TL ve üzeri", min: 2500, max: null },
] as const;

const fmtSync = (iso: string | null | undefined) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Istanbul",
  }).format(d);
};

/**
 * İnteraktif Keşfet & Fiyat Aralığına Göre Seri Önerici:
 * - Mağazalardan her 6 saatte bir otomatik taranan canlı katalogla beslenir; yeni mangalar otomatik eklenir.
 * - Türkiye'de gerçekten tamamlanmış seriler, devam eden seriler ve tek ciltlik tam öyküler ayrılır.
 */
export function DiscoverExplorer({ catalog, lastSync }: { catalog: CuratedSeries[]; lastSync?: string | null }) {
  const [status, setStatus] = useState<StatusFilter>("completed");
  const [preset, setPreset] = useState<string>("any");
  const [minTl, setMinTl] = useState<string>("");
  const [maxTl, setMaxTl] = useState<string>("");
  const [genre, setGenre] = useState<string>("Tümü");
  const [sort, setSort] = useState<SortMode>("popular");
  const [shown, setShown] = useState(24);
  const syncLabel = fmtSync(lastSync);

  const genres = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of catalog) {
      for (const g of s.genres) counts.set(g, (counts.get(g) ?? 0) + 1);
    }
    return ["Tümü", ...[...counts.entries()].sort((a, b) => b[1] - a[1]).map(([g]) => g)];
  }, [catalog]);

  const counts = useMemo(() => {
    const completed = catalog.filter((s) => s.completed).length;
    const ongoing = catalog.filter((s) => !s.completed).length;
    const oneshot = catalog.filter((s) => s.completed && s.volumes === 1).length;
    return { all: catalog.length, completed, ongoing, oneshot };
  }, [catalog]);

  const applyPreset = (id: string) => {
    setPreset(id);
    const p = BUDGET_PRESETS.find((x) => x.id === id);
    setMinTl(p?.min !== null && p?.min !== undefined ? String(p.min) : "");
    setMaxTl(p?.max !== null && p?.max !== undefined ? String(p.max) : "");
    setShown(24);
  };

  const filtered = useMemo(() => {
    const minKurus = minTl.trim() && Number.isFinite(Number(minTl)) ? Math.round(Number(minTl) * 100) : null;
    const maxKurus = maxTl.trim() && Number.isFinite(Number(maxTl)) ? Math.round(Number(maxTl) * 100) : null;

    const list = catalog.filter((s) => {
      if (status === "completed" && !s.completed) return false;
      if (status === "ongoing" && s.completed) return false;
      if (status === "oneshot" && !(s.completed && s.volumes === 1)) return false;
      if (genre !== "Tümü" && !s.genres.includes(genre)) return false;
      if (minKurus !== null && s.totalCost < minKurus) return false;
      if (maxKurus !== null && s.totalCost > maxKurus) return false;
      return true;
    });

    list.sort((a, b) => {
      if (sort === "newest") return (b.latestAt ?? "").localeCompare(a.latestAt ?? "") || b.id - a.id;
      if (sort === "total_asc") return a.totalCost - b.totalCost || b.popularity - a.popularity;
      if (sort === "avg_asc") return a.avgPrice - b.avgPrice || b.popularity - a.popularity;
      if (sort === "short") return a.volumes - b.volumes || a.totalCost - b.totalCost;
      if (sort === "long") return b.volumes - a.volumes || b.popularity - a.popularity;
      return b.popularity - a.popularity || a.totalCost - b.totalCost;
    });

    return list;
  }, [catalog, status, genre, minTl, maxTl, sort]);

  return (
    <section className="space-y-5">
      <div className="glass-strong space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600/15 px-2.5 py-0.5 font-bold text-emerald-800 dark:text-emerald-300">
                <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
                Canlı katalog · {catalog.length} seri
              </span>
              {syncLabel && (
                <span className="text-muted">Son otomatik güncelleme: {syncLabel}</span>
              )}
            </div>
            <h1 className="page-title">Keşfet &amp; Bütçene Göre Seri Bul</h1>
            <p className="mt-1 text-xs text-muted sm:text-sm">
              Yeni çıkan mangalar mağazalardan otomatik eklenir; tamamlanmış ve devam eden serileri bütçene göre filtrele.
            </p>
          </div>
          <Link href="/oneri-botu" className="btn-primary px-4 py-2 text-xs">
            ✨ Manga Öneri Botu’nu dene →
          </Link>
        </div>

        {/* 1. Seri Durumu Ayrımı */}
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Seri yayın durumu">
          {(
            [
              ["completed", `Tamamlanmış Seriler (${counts.completed})`],
              ["ongoing", `Devam Eden Seriler (${counts.ongoing})`],
              ["oneshot", `Tek Ciltlik Tam Hikayeler (${counts.oneshot})`],
              ["all", `Tüm Seriler (${counts.all})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={status === key}
              onClick={() => { setStatus(key); setShown(24); }}
              className={`tab text-xs sm:text-sm ${status === key ? "tab-on" : ""}`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 2. Fiyat Aralığına Göre Seri Önerici */}
        <div className="rounded-2xl border border-line bg-bg/50 p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-ink">Toplam seri fiyat aralığı (TL)</span>
            <div className="flex items-center gap-2 text-xs">
              <label className="sr-only" htmlFor="kesfet-sirala">Sırala</label>
              <select
                id="kesfet-sirala"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortMode)}
                className="rounded-full border border-line bg-bg px-3 py-1 text-xs font-semibold"
              >
                <option value="popular">En popüler</option>
                <option value="newest">En yeni eklenenler</option>
                <option value="total_asc">Toplam en ucuz</option>
                <option value="avg_asc">Cilt başına en ucuz</option>
                <option value="short">En kısa seri</option>
                <option value="long">En uzun seri</option>
              </select>
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {BUDGET_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`glass-btn rounded-full px-3 py-1 text-xs ${preset === p.id ? "glass-btn-active" : ""}`}
              >
                {p.label}
              </button>
            ))}
            <div className="ml-auto flex items-center gap-1.5 text-xs">
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={minTl}
                onChange={(e) => { setMinTl(e.target.value); setPreset("custom"); }}
                placeholder="Min TL"
                aria-label="En az bütçe TL"
                className="w-20 rounded-full border border-line bg-bg px-3 py-1 text-xs"
              />
              <span className="text-muted">–</span>
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={maxTl}
                onChange={(e) => { setMaxTl(e.target.value); setPreset("custom"); }}
                placeholder="Max TL"
                aria-label="En fazla bütçe TL"
                className="w-20 rounded-full border border-line bg-bg px-3 py-1 text-xs"
              />
            </div>
          </div>

          {/* 3. Tür Filtreleri */}
          <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto border-t border-line pt-2.5">
            {genres.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => { setGenre(g); setShown(24); }}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  genre === g
                    ? "bg-accent text-on-accent font-semibold"
                    : "glass-btn py-1 text-muted hover:text-ink"
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Sonuç Başlığı */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm text-muted">
          <b className="text-ink">{filtered.length}</b> seri kriterlerine uyuyor
          {status === "completed" && " · Yalnızca Türkiye’de tüm ciltleri tamamlanmış seriler ve tek ciltlik tam öyküler"}
          {status === "ongoing" && " · Türkiye’de yeni ciltleri çıkmaya devam eden seriler"}
        </p>
      </div>

      {!filtered.length ? (
        <div className="glass p-8 text-center text-sm text-muted">
          Bu fiyat aralığı ve tür kombinasyonunda seri bulunamadı. Bütçe aralığını genişletmeyi dene.
        </div>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {filtered.slice(0, shown).map((s) => (
              <li key={s.id}>
                <Link href={`/seri/${s.slug}`} prefetch={false} className="glass-card group flex h-full flex-col p-2.5">
                  <div className="relative overflow-hidden rounded-xl">
                    <Cover title={s.title} url={s.coverUrl} small sizes="(max-width: 640px) 45vw, 190px" />
                    <span
                      className={`absolute top-1.5 left-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold shadow-xs ${
                        s.completed
                          ? "bg-[#15803d] text-white"
                          : "bg-amber-400/95 text-stone-950"
                      }`}
                    >
                      {s.completed ? (s.volumes === 1 ? "Tek Cilt · Tam" : "Tamamlandı") : "Devam Ediyor"}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 px-0.5 text-sm leading-snug font-semibold group-hover:text-accent2">
                    {s.title}
                  </p>
                  <p className="px-0.5 text-xs text-muted">
                    {s.publisher} · {s.volumes} cilt
                    {s.jpVolumes && !s.completed && s.jpVolumes > s.volumes ? ` (Orijinal ${s.jpVolumes})` : ""}
                  </p>
                  <div className="mt-auto px-0.5 pt-2">
                    <p className="font-mono text-sm font-bold text-price">
                      {s.volumes === 1 ? formatPrice(s.totalCost) : `Toplam ${formatPrice(s.totalCost)}`}
                    </p>
                    {s.volumes > 1 && (
                      <p className="text-[11px] text-muted">Ort. {formatPrice(s.avgPrice)} / cilt</p>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          {shown < filtered.length && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setShown((n) => n + 24)}
                className="glass-btn rounded-full px-6 py-2 text-xs"
              >
                Daha fazla seri göster ({filtered.length - shown} kaldı)
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
