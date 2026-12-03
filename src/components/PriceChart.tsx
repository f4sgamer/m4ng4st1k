"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { dailySeries, lowest, type HistoryPoint } from "@/lib/history";
import { formatPrice } from "@/lib/text";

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
  if (!data.length) return <p className="text-muted">Bu cilt için henüz fiyat kaydı yok.</p>;
  const values = data.flatMap((r) => lines.map((s) => r[`s${s.id}`])).filter((x): x is number => x != null);
  if (!values.length) values.push(0);
  const pad = Math.max(500, (Math.max(...values) - Math.min(...values)) * 0.15);
  const domain = [Math.max(0, Math.floor((Math.min(...values) - pad) / 1000) * 1000), Math.ceil((Math.max(...values) + pad) / 1000) * 1000];
  const changed = data.filter((r, i) => i === 0 || i === data.length - 1 || stores.some((s) => r[`s${s.id}`] !== data[i - 1][`s${s.id}`]));
  return (
    <div className={compact ? "flex h-full min-h-0 flex-col" : "border border-line bg-card p-4"}>
      {compact && <h2 className="book-h">Fiyat geçmişi</h2>}
      <div className={`${compact ? "mb-1" : "mb-3"} flex flex-wrap items-center justify-between gap-x-3 gap-y-1`}>
        <ul className="flex flex-wrap gap-x-3 gap-y-0 text-xs">
          {stores.map((s) => (
            <li key={s.id}>
              <button type="button" aria-pressed={shown.includes(s.id)} onClick={() => setPicked(shown.includes(s.id) ? shown.filter((x) => x !== s.id) : [...shown, s.id])}
                className={`flex cursor-pointer items-center gap-2 py-1 hover:text-accent ${shown.includes(s.id) ? "" : "text-muted line-through"}`}>
                <svg aria-hidden width="22" height="4"><line x1="0" y1="2" x2="22" y2="2" stroke={color(s.id)} strokeWidth="2" strokeDasharray={dash(s.id)} opacity={shown.includes(s.id) ? 1 : 0.4} /></svg>{s.name}
              </button>
            </li>
          ))}
        </ul>
        <div role="group" aria-label="Zaman aralığı" className="flex gap-2">
          {([30, 90] as const).map((d) => (
            <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}
              className={`cursor-pointer border px-2.5 py-1 text-xs ${days === d ? "border-accent bg-accent font-semibold text-on-accent" : "border-line hover:border-accent"}`}>{d} gün</button>
          ))}
        </div>
      </div>
      {low && <p className={`${compact ? "mb-1 text-xs" : "mb-3 text-sm"} text-muted`}>Son {days} günün en düşüğü <b className="text-ink">{formatPrice(low.price)}</b> ({day(low.t)})</p>}
      {data.length < 2 ? (
        <p className="py-6 text-sm text-muted">Takibe yeni başladık. Grafik, yarından itibaren çizilmeye başlayacak.</p>
      ) : (
        <div className={compact ? "min-h-0 flex-1 max-lg:h-52 max-lg:flex-none" : "h-64"} role="img" aria-label={`Son ${days} günün mağazalara göre fiyat grafiği`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--c-line)" />
              <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={day} tick={{ fill: "var(--c-muted)", fontSize: 12 }} tickLine={false} axisLine={{ stroke: "var(--c-line)" }} minTickGap={40} />
              <YAxis domain={domain} tickFormatter={(v: number) => `${Math.round(v / 100)} TL`} tick={{ fill: "var(--c-muted)", fontSize: 12 }} tickLine={false} axisLine={false} width={58} />
              <Tooltip cursor={{ stroke: "var(--c-muted)" }} labelFormatter={(t) => day(Number(t))} formatter={(v, n) => [formatPrice(Number(v)), n]}
                contentStyle={{ background: "var(--c-bg)", border: "1px solid var(--c-line)", borderRadius: 8 }} labelStyle={{ color: "var(--c-muted)" }} itemStyle={{ color: "var(--c-text)" }} />
              {lines.map((s) => (
                <Line key={s.id} dataKey={`s${s.id}`} name={s.name} type="stepAfter" stroke={color(s.id)} strokeDasharray={dash(s.id)} strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: "var(--c-card)", strokeWidth: 2 }} isAnimationActive={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      {!compact && <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted">Tablo olarak göster</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left">
            <thead><tr><th className="py-1 pr-4">Tarih</th>{stores.map((s) => <th key={s.id} className="py-1 pr-4">{s.name}</th>)}</tr></thead>
            <tbody>{changed.map((r) => (
              <tr key={r.t} className="border-t border-line"><td className="py-1 pr-4">{day(r.t)}</td>
                {stores.map((s) => { const x = r[`s${s.id}`]; return <td key={s.id} className="py-1 pr-4">{x == null ? "Stokta yok" : formatPrice(x)}</td>; })}</tr>
            ))}</tbody>
          </table>
        </div>
      </details>}
    </div>
  );
}
