"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { CuratedSeries } from "@/db/queries";
import { formatPrice } from "@/lib/text";
import { Cover } from "./Cover";
import { PageBand, PageHero } from "./PageBand";

type StatusFilter = "all" | "completed" | "ongoing" | "oneshot";
type SortMode = "popular" | "newest" | "total_asc" | "avg_asc" | "short" | "long";

const BUDGET_PRESETS = [
  { id: "any", label: "Tüm fiyatlar", min: null, max: null },
  { id: "u500", label: "500 TL altı", min: null, max: 500 },
  { id: "500-1000", label: "500 – 1.000 TL", min: 500, max: 1000 },
  { id: "1000-2500", label: "1.000 – 2.500 TL", min: 1000, max: 2500 },
  { id: "2500+", label: "2.500 TL+", min: 2500, max: null },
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

/** İnteraktif Keşfet & Fiyat Aralığına Göre Seri Önerici — Sarı dergi başlık bandı + keskin kapak ızgarası. */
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
    <>
      <PageHero
        tone="yl"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Keşfet" }]}
        eyebrow={
          <>
            <span className="mag-badge mag-badge-ink">
              <span className="size-2 rounded-full bg-[var(--mag-yellow)]" aria-hidden />
              Canlı katalog · {catalog.length} seri
            </span>
            {syncLabel && <span className="text-xs font-bold opacity-80">Son güncelleme: {syncLabel}</span>}
          </>
        }
        title="Keşfet & Bütçene Göre Seri Bul"
        subtitle="Yeni çıkan mangalar mağazalardan otomatik eklenir; tamamlanmış ve devam eden serileri toplam set bütçene göre filtrele."
        actions={
          <Link href="/oneri-asistani" className="btn-primary text-xs">
            <svg viewBox="0 0 24 24" className="size-3.5 shrink-0" fill="currentColor" aria-hidden>
              <path d="M12 2l2.1 6.3L20.5 10l-6.4 1.7L12 18l-2.1-6.3L3.5 10l6.4-1.7z" />
            </svg>
            Kararsız mısın? AI Asistan&apos;a sor →
          </Link>
        }
      >
        {/* 1. Seri Durumu Sekmeleri */}
        <div className="mag-tabs pt-1" role="tablist" aria-label="Seri yayın durumu">
          {(
            [
              ["completed", `Tamamlanmış (${counts.completed})`],
              ["ongoing", `Devam Eden (${counts.ongoing})`],
              ["oneshot", `Tek Cilt (${counts.oneshot})`],
              ["all", `Tümü (${counts.all})`],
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

        {/* 2. Bütçe & Tür Kontrol Paneli */}
        <div className="mag-panel space-y-3.5 p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-xs font-extrabold uppercase tracking-wide">Toplam seri fiyat aralığı (TL)</span>
            <div className="w-full sm:w-auto">
              <label className="sr-only" htmlFor="kesfet-sirala">Sırala</label>
              <select
                id="kesfet-sirala"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortMode)}
                className="mag-select w-full cursor-pointer sm:w-auto"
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

          <div className="flex flex-col gap-2.5 md:flex-row md:flex-wrap md:items-center">
            <div className="mag-tabs md:flex-wrap">
              {BUDGET_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`tab min-h-9 text-xs ${preset === p.id ? "tab-on" : ""}`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 md:ml-auto md:flex md:items-center">
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={minTl}
                onChange={(e) => { setMinTl(e.target.value); setPreset("custom"); }}
                placeholder="Min TL"
                aria-label="En az bütçe TL"
                className="mag-input w-full md:w-28"
              />
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={maxTl}
                onChange={(e) => { setMaxTl(e.target.value); setPreset("custom"); }}
                placeholder="Max TL"
                aria-label="En fazla bütçe TL"
                className="mag-input w-full md:w-28"
              />
            </div>
          </div>

          {/* 3. Tür Filtreleri */}
          <div className="mag-tabs border-t-2 border-line pt-3">
            {genres.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => { setGenre(g); setShown(24); }}
                className={`tab min-h-9 text-xs ${genre === g ? "tab-on" : ""}`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
      </PageHero>

      <PageBand tone="wh" innerClassName="space-y-6">
        <p className="text-sm font-medium text-muted">
          <b className="font-extrabold text-ink">{filtered.length}</b> seri kriterlerine uyuyor
          {status === "completed" && " · Türkiye'de tamamlanmış seriler ve tek ciltlik tam öyküler"}
          {status === "ongoing" && " · Türkiye'de yeni ciltleri çıkmaya devam eden seriler"}
        </p>

        {!filtered.length ? (
          <div className="mag-panel p-8 text-center text-sm text-muted">
            Bu fiyat aralığı ve tür kombinasyonunda seri bulunamadı. Bütçe aralığını genişletmeyi dene.
          </div>
        ) : (
          <>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {filtered.slice(0, shown).map((s) => (
                <li key={s.id}>
                  <Link href={`/seri/${s.slug}`} prefetch={false} className="mag-it group h-full">
                    <div className="mag-cv">
                      <Cover
                        title={s.title}
                        url={s.coverUrl}
                        fillContainer
                        small
                        sizes="(max-width: 640px) 46vw, 190px"
                      />
                      <span
                        className={`mag-badge absolute top-0 right-0 z-10 border-0 ${
                          s.completed ? "mag-badge-ok" : "mag-badge-preorder"
                        }`}
                      >
                        {s.completed ? (s.volumes === 1 ? "Tek Cilt" : "Tamamlandı") : "Devam"}
                      </span>
                    </div>
                    <h3 className="line-clamp-2">{s.title}</h3>
                    <span className="mag-sm truncate">
                      {s.publisher} · {s.volumes} cilt
                      {s.jpVolumes && !s.completed && s.jpVolumes > s.volumes ? ` (JP ${s.jpVolumes})` : ""}
                    </span>
                    <span className="mag-pr text-[1.28rem]">{formatPrice(s.totalCost)}</span>
                    {s.volumes > 1 && (
                      <span className="mag-sm text-xs">Cilt başı {formatPrice(s.avgPrice)}</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>

            {shown < filtered.length && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setShown((n) => n + 24)}
                  className="btn-primary px-6 text-sm"
                >
                  Daha fazla seri göster ({filtered.length - shown} kaldı)
                </button>
              </div>
            )}
          </>
        )}
      </PageBand>
    </>
  );
}
