"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { dailySeries, lowest, type HistoryPoint } from "@/lib/history";
import { formatPrice } from "@/lib/text";
import { StoreLogo } from "./StoreLogo";

type Store = { id: number; name: string };
const day = (t: number) => new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "Europe/Istanbul" }).format(t);
/** Renk + çizgi biçimi mağazaya aittir, sıraya değil: seçim değişse de aynı kalır. */
const color = (id: number) => `var(--chart-${((id - 1) % 4) + 1})`;
const dash = (id: number) => ["", "7 4", "2 3", "10 3 2 3"][Math.floor((id - 1) / 4) % 4];
const MAX = 4;

export function PriceChart({ points, stores, now, compact }: { points: HistoryPoint[]; stores: Store[]; now: number; compact?: boolean }) {
  const [days, setDays] = useState<30 | 90>(30);
  const data = useMemo(() => dailySeries(points, days, now), [points, days, now]);
  const low = lowest(data);
  const [picked, setPicked] = useState<number[] | null>(null);
  const latest = data.at(-1);
  // Başlangıçta en ucuz dört mağaza çizilir; diğerleri göstergeden açılır.
  const shown = picked ?? [...stores].sort((a, b) => (latest?.[`s${a.id}`] ?? 1e12) - (latest?.[`s${b.id}`] ?? 1e12)).slice(0, MAX).map((s) => s.id);
  const lines = stores.filter((s) => shown.includes(s.id));
  if (!data.length) return <p className="text-sm text-muted">Bu cilt için henüz fiyat kaydı yok.</p>;
  const values = data.flatMap((r) => lines.map((s) => r[`s${s.id}`])).filter((x): x is number => x != null);
  if (!values.length) values.push(0);
  const pad = Math.max(500, (Math.max(...values) - Math.min(...values)) * 0.15);
  const domain = [Math.max(0, Math.floor((Math.min(...values) - pad) / 1000) * 1000), Math.ceil((Math.max(...values) + pad) / 1000) * 1000];
  const changed = data.filter((r, i) => i === 0 || i === data.length - 1 || stores.some((s) => r[`s${s.id}`] !== data[i - 1][`s${s.id}`]));

  return (
    <div className={compact ? "flex h-full min-h-0 flex-col" : ""}>
      <div className={`${compact ? "mb-1.5" : "mb-3"} flex flex-wrap items-center justify-between gap-x-3 gap-y-2`}>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
          {stores.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                aria-pressed={shown.includes(s.id)}
                onClick={() => setPicked(shown.includes(s.id) ? shown.filter((x) => x !== s.id) : [...shown, s.id])}
                className={`flex min-h-9 cursor-pointer items-center gap-1.5 py-1 font-bold hover:text-accent2 ${shown.includes(s.id) ? "" : "text-muted line-through opacity-65"}`}
              >
                <svg aria-hidden width="18" height="4">
                  <line x1="0" y1="2" x2="18" y2="2" stroke={color(s.id)} strokeWidth="2.5" strokeDasharray={dash(s.id)} opacity={shown.includes(s.id) ? 1 : 0.4} />
                </svg>
                <StoreLogo name={s.name} size="xs" />
                {s.name}
              </button>
            </li>
          ))}
        </ul>
        <div role="group" aria-label="Zaman aralığı" className="flex gap-1.5">
          {([30, 90] as const).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={days === d}
              onClick={() => setDays(d)}
              className={`tab min-h-9 px-3 py-1 text-xs ${days === d ? "tab-on" : ""}`}
            >
              {d} gün
            </button>
          ))}
        </div>
      </div>

      {low && (
        <p className={`${compact ? "mb-1 text-xs" : "mb-3 text-sm"} text-muted`}>
          Son {days} günün en düşüğü{" "}
          <span className="mag-price text-base text-ink">{formatPrice(low.price)}</span> ({day(low.t)})
        </p>
      )}

      {data.length < 2 ? (
        <p className="py-6 text-sm text-muted">Takibe yeni başladık. Grafik, yarından itibaren çizilmeye başlayacak.</p>
      ) : (
        <div className={compact ? "min-h-0 flex-1 max-lg:h-52 max-lg:flex-none" : "h-64"} role="img" aria-label={`Son ${days} günün mağazalara göre fiyat grafiği`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--c-line)" />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={["dataMin", "dataMax"]}
                tickFormatter={day}
                tick={{ fill: "var(--c-muted)", fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: "var(--mag-border)" }}
                minTickGap={36}
              />
              <YAxis
                domain={domain}
                tickFormatter={(v: number) => `${Math.round(v / 100)}₺`}
                tick={{ fill: "var(--c-muted)", fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={50}
              />
              <Tooltip
                cursor={{ stroke: "var(--mag-border)" }}
                labelFormatter={(t) => day(Number(t))}
                formatter={(v, n) => [formatPrice(Number(v)), n]}
                contentStyle={{
                  background: "var(--c-card-solid)",
                  border: "2.5px solid var(--mag-border)",
                  borderRadius: 0,
                  fontWeight: 700,
                }}
                labelStyle={{ color: "var(--c-muted)", fontWeight: 700 }}
                itemStyle={{ color: "var(--c-text)" }}
              />
              {lines.map((s) => (
                <Line
                  key={s.id}
                  dataKey={`s${s.id}`}
                  name={s.name}
                  type="stepAfter"
                  stroke={color(s.id)}
                  strokeDasharray={dash(s.id)}
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 4, stroke: "var(--c-card-solid)", strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {!compact && (
        <details className="mt-4 border-t-2 border-line pt-3 text-sm">
          <summary className="inline-flex min-h-9 cursor-pointer items-center font-bold text-ink hover:text-accent2">
            Tablo olarak göster
          </summary>
          <div className="mt-2 overflow-x-auto">
            <table className="adm">
              <thead>
                <tr>
                  <th>Tarih</th>
                  {stores.map((s) => (
                    <th key={s.id}>{s.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {changed.map((r) => (
                  <tr key={r.t}>
                    <td className="whitespace-nowrap font-bold">{day(r.t)}</td>
                    {stores.map((s) => {
                      const x = r[`s${s.id}`];
                      return (
                        <td key={s.id} className="whitespace-nowrap">
                          {x == null ? <span className="text-muted">Stokta yok</span> : formatPrice(x)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}
