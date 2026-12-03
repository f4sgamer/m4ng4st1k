"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

const MONTH_FMT = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" });
const SHORT_FMT = new Intl.DateTimeFormat("tr-TR", { month: "short", year: "2-digit", timeZone: "UTC" });

function shiftIso(y: number, m: number, delta: number) {
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return {
    y: dt.getUTCFullYear(),
    m: dt.getUTCMonth() + 1,
    iso: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`,
    label: MONTH_FMT.format(dt),
    short: SHORT_FMT.format(dt),
  };
}

/**
 * Takvim ay değiştirici: önceki/sonraki ay geçişinde anlık yüklenme çubuğu,
 * seçili ay vurgusu ve hızlı ay kısayollarıyla geçişi net biçimde hissettirir.
 */
export function CalendarMonthNav({
  year,
  month,
  onlyMine,
  count,
}: {
  year: number;
  month: number;
  onlyMine: boolean;
  count: number;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const cur = shiftIso(year, month, 0);
  const prev = shiftIso(year, month, -1);
  const next = shiftIso(year, month, 1);
  const quickMonths = [-2, -1, 0, 1, 2].map((d) => shiftIso(year, month, d));

  const go = (iso?: string) => {
    const p = new URLSearchParams();
    if (iso) p.set("ay", iso);
    if (onlyMine) p.set("benim", "1");
    const qs = p.toString();
    startTransition(() => {
      router.push(qs ? `/takvim?${qs}` : "/takvim");
    });
  };

  return (
    <div className="glass-strong relative overflow-hidden p-4 sm:p-5">
      {/* Geçiş sırasında üstte akan belirgin yüklenme çubuğu */}
      {isPending && (
        <div className="absolute inset-x-0 top-0 h-1 overflow-hidden bg-accent2/20" aria-hidden>
          <div className="h-full w-1/2 animate-pulse bg-accent2" />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-accent2">Seçili takvim dönemi</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2.5">
            <h1 className="page-title capitalize">{cur.label}</h1>
            <span className="glass-pill px-2.5 py-0.5 text-xs font-bold text-ink">
              {isPending ? "Yükleniyor…" : `${count} cilt`}
            </span>
          </div>
        </div>

        <nav aria-label="Ay seçimi" className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isPending}
            onClick={() => go(prev.iso)}
            className="glass-btn rounded-full px-3.5 py-1.5 text-xs"
          >
            ← {prev.short}
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() => go(undefined)}
            className="glass-btn rounded-full px-3.5 py-1.5 text-xs"
          >
            Bu ay
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() => go(next.iso)}
            className="glass-btn rounded-full px-3.5 py-1.5 text-xs"
          >
            {next.short} →
          </button>
        </nav>
      </div>

      {/* Hızlı 5 aylık şerit: kullanıcı hangi aydan hangi aya geçtiğini tek bakışta görür */}
      <div className="no-scrollbar mt-3.5 flex gap-1.5 overflow-x-auto border-t border-line pt-3">
        {quickMonths.map((qm) => {
          const isCur = qm.iso === cur.iso;
          return (
            <button
              key={qm.iso}
              type="button"
              disabled={isPending}
              aria-current={isCur ? "date" : undefined}
              onClick={() => go(qm.iso)}
              className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1 text-xs font-semibold capitalize transition-all ${
                isCur
                  ? "bg-accent text-on-accent shadow-sm"
                  : "glass-btn py-1 text-muted hover:text-ink"
              }`}
            >
              {qm.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
