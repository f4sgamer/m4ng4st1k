"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { dailySeries, lowest, priceLog, type HistoryPoint, type ChartRow, type LogCell } from "@/lib/history";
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

      {!compact && <PriceLog rows={data} stores={lines} />}
    </div>
  );
}

const PAGE = 8;

/** Bir önceki kayda göre değişim: düşüş yeşil, artış kırmızı; stok giriş/çıkışı yazıyla. */
function Delta({ c }: { c: LogCell }) {
  if (!c.changed) return null;
  if (c.price === null) return <span className="text-xs font-bold text-muted">Stoktan çıktı</span>;
  if (c.prev === null) return <span className="text-xs font-bold text-muted">Stoğa girdi</span>;
  const d = c.price - c.prev;
  return (
    <span className={`whitespace-nowrap text-xs font-bold ${d < 0 ? "text-drop" : "text-price"}`}>
      <span aria-hidden>{d < 0 ? "▼" : "▲"}</span>
      <span className="sr-only">{d < 0 ? "düştü" : "arttı"}</span> {formatPrice(Math.abs(d))}
    </span>
  );
}

/**
 * Fiyat değişim tablosu: grafikte seçili mağazalar, yalnızca değişen günler, en yeni üstte.
 * Mobilde mağazalar sütun olarak sığmadığından her gün bir kart olur ve yalnızca değişen mağazaları listeler.
 */
function PriceLog({ rows, stores }: { rows: ChartRow[]; stores: Store[] }) {
  const [all, setAll] = useState(false);
  const log = useMemo(() => priceLog(rows, stores.map((s) => s.id)), [rows, stores]);
  const name = new Map(stores.map((s) => [s.id, s.name]));
  const shown = all ? log : log.slice(0, PAGE);
  const price = (c: LogCell, strong: boolean) =>
    c.price === null ? <span className="text-muted">Stokta yok</span> : <span className={strong ? "font-extrabold text-ink" : "text-muted"}>{formatPrice(c.price)}</span>;

  return (
    <details className="mt-4 border-t border-line pt-3 text-sm">
      <summary className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 font-bold text-ink hover:text-accent2">
        Tablo olarak göster
        {log.length > 0 && <span className="text-xs font-semibold text-muted">({log.length} kayıt)</span>}
      </summary>

      {!stores.length ? (
        <p className="mt-2 text-muted">Tabloda görmek için yukarıdan en az bir mağaza seçin.</p>
      ) : (
        <>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span>Grafikte seçili mağazalar · en yeni değişiklik üstte</span>
            <span className="inline-flex items-center gap-1">
              <span aria-hidden className="inline-block size-3 rounded-sm border border-line bg-[color-mix(in_srgb,var(--tag)_45%,transparent)]" /> Günün en ucuzu
            </span>
          </p>

          {/* Mobil: gün kartları */}
          <ol className="mt-2 grid gap-2 sm:hidden">
            {shown.map((e) => (
              <li key={e.t} className="rounded-2xl border border-line p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-bold text-ink">
                    {day(e.t)}
                    {e.first && <span className="ml-1.5 text-xs font-semibold text-muted">İlk kayıt</span>}
                  </span>
                  {e.min !== null && (
                    <span className="text-xs text-muted">
                      En ucuz <span className="mag-price text-sm text-ink">{formatPrice(e.min)}</span>
                    </span>
                  )}
                </div>
                <ul className="mt-2 grid gap-1.5">
                  {(e.first ? e.cells : e.cells.filter((c) => c.changed)).map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <StoreLogo name={name.get(c.id) ?? ""} size="xs" />
                        <span className="truncate font-bold">{name.get(c.id)}</span>
                        {e.cheapest.includes(c.id) && <span className="mag-badge mag-badge-yl shrink-0">En ucuz</span>}
                      </span>
                      <span className="flex shrink-0 flex-col items-end leading-tight">
                        {price(c, true)}
                        <Delta c={c} />
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>

          {/* Masaüstü: çok mağazada yatay kaydırılırken tarih sütunu sabit kalır */}
          <div className="mt-2 hidden overflow-x-auto sm:block">
            <table className="adm">
              <thead>
                <tr>
                  <th className="sticky left-0 z-20 bg-[var(--c-card-solid)] pl-1">Tarih</th>
                  {stores.map((s) => (
                    <th key={s.id}>
                      <span className="flex items-center gap-1.5">
                        <StoreLogo name={s.name} size="xs" />
                        {s.name}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => (
                  <tr key={e.t}>
                    <th scope="row" className="sticky left-0 z-10 whitespace-nowrap bg-[var(--c-card-solid)] pl-1 font-bold">
                      {day(e.t)}
                      {e.first && <span className="block text-xs font-semibold text-muted">İlk kayıt</span>}
                    </th>
                    {e.cells.map((c) => {
                      const best = e.cheapest.includes(c.id);
                      return (
                        <td key={c.id} className={`whitespace-nowrap ${best ? "bg-[color-mix(in_srgb,var(--tag)_45%,transparent)]" : ""}`}>
                          <span className="flex flex-col pl-1 leading-tight">
                            {price(c, e.first || c.changed || best)}
                            {best && <span className="sr-only">(günün en ucuzu)</span>}
                            <Delta c={c} />
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {log.length > PAGE && (
            <button type="button" onClick={() => setAll(!all)} className="tab mt-3 min-h-9 w-full px-3 py-1 text-xs sm:w-auto">
              {all ? "Daha az göster" : `Tümünü göster (${log.length - PAGE} kayıt daha)`}
            </button>
          )}
        </>
      )}
    </details>
  );
}
