"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { dailySeries, lowest, priceLog, storeTrend, type HistoryPoint, type ChartRow, type LogCell, type StoreTrend } from "@/lib/history";
import { formatPrice } from "@/lib/text";
import { StoreLogo } from "./StoreLogo";

type Store = { id: number; name: string };
const day = (t: number) => new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "Europe/Istanbul" }).format(t);
const names = new Intl.ListFormat("tr", { type: "conjunction" });
const COLORS = 8;

/** Fiyatın oynadığı günlerde düşüş ▼ / artış ▲, çizginin sonunda nokta. Diğer günler boş kalır. */
function Mark({ cx, cy, index = 0, id, rows, fill, faded }: { cx?: number; cy?: number; index?: number; id: number; rows: ChartRow[]; fill: string; faded: boolean }) {
  const v = rows[index]?.[`s${id}`] ?? null;
  if (cx == null || cy == null || v === null) return null;
  const prev = index ? (rows[index - 1][`s${id}`] ?? null) : null;
  const ring = { fill, stroke: "var(--c-bg)", strokeWidth: 1.5, strokeLinejoin: "round" as const, opacity: faded ? 0.25 : 1 };
  if (prev !== null && v !== prev) {
    const d = v < prev ? 1 : -1;
    return <path d={`M${cx - 6.5} ${cy - 5 * d}h13L${cx} ${cy + 6 * d}Z`} {...ring} />;
  }
  const next = rows[index + 1]?.[`s${id}`] ?? null;
  return next === null ? <circle cx={cx} cy={cy} r={4.5} {...ring} /> : null;
}

/** Dönem başından bugüne ne oldu: düştü / arttı / değişmedi. */
function Trend({ t }: { t: StoreTrend }) {
  if (t.last === null) return null;
  if (t.diff === 0) return <span className="text-xs text-muted">{t.moved ? "Eski fiyatına döndü" : "Değişmedi"}</span>;
  const down = t.diff < 0;
  return (
    <span className={`whitespace-nowrap text-xs font-bold ${down ? "text-drop" : "text-price"}`}>
      <span aria-hidden>{down ? "▼" : "▲"}</span> {formatPrice(Math.abs(t.diff))} {down ? "düştü" : "arttı"}
    </span>
  );
}

export function PriceChart({ points, stores, now }: { points: HistoryPoint[]; stores: Store[]; now: number }) {
  const [days, setDays] = useState<30 | 90>(30);
  /** Öne çıkarılan mağaza; null iken bütün çizgiler eşit görünür. */
  const [focus, setFocus] = useState<number | null>(null);
  const data = useMemo(() => dailySeries(points, days, now), [points, days, now]);
  // Her mağaza bu ciltte kendine ait bir renk alır; aynı renk iki mağazaya verilmez, seçim ve aralık değişse de renk değişmez.
  const color = useMemo(() => {
    const ids = stores.map((s) => s.id).sort((a, b) => a - b);
    return new Map(ids.map((id, i) => [id, i < COLORS ? `var(--chart-${i + 1})` : "var(--c-muted)"]));
  }, [stores]);
  if (!data.length) return <p className="text-sm text-muted">Bu cilt için henüz fiyat kaydı yok.</p>;

  const name = new Map(stores.map((s) => [s.id, s.name]));
  // Ucuzdan pahalıya; stokta olmayanlar sonda. Bu dönemde hiç fiyatı görülmeyen mağaza listelenmez.
  const list = stores
    .map((s) => ({ ...s, trend: storeTrend(data, s.id) }))
    .filter((s) => s.trend.last !== null)
    .sort((a, b) => (a.trend.price ?? 1e12) - (b.trend.price ?? 1e12) || a.id - b.id);
  const active = list.some((s) => s.id === focus) ? focus : null;
  const low = lowest(data);
  const fell = list.filter((s) => s.trend.price !== null && s.trend.diff < 0).sort((a, b) => a.trend.diff - b.trend.diff);
  const values = data.flatMap((r) => list.map((s) => r[`s${s.id}`])).filter((x): x is number => x != null);
  const pad = Math.max(500, (Math.max(...values) - Math.min(...values)) * 0.15);
  const domain = [Math.max(0, Math.floor((Math.min(...values) - pad) / 1000) * 1000), Math.ceil((Math.max(...values) + pad) / 1000) * 1000];
  // Öne çıkan çizgi en son çizilir ki aynı fiyattaki diğerlerinin altında kalmasın.
  const lines = [...list].sort((a, b) => Number(a.id === active) - Number(b.id === active));

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="grid gap-0.5 text-sm text-muted">
          <p className="font-bold text-ink">
            {fell.length ? (
              <>
                <span aria-hidden className="text-drop">▼</span> Son {days} günde fiyatı düşen: {names.format(fell.map((s) => s.name))}
              </>
            ) : (
              `Son ${days} günde fiyatı düşen mağaza yok`
            )}
          </p>
          {low && (
            <p>
              En düşük <span className="mag-price text-base text-ink">{formatPrice(low.price)}</span> (
              {names.format(low.storeIds.map((id) => name.get(id) ?? ""))}, {day(low.t)})
            </p>
          )}
        </div>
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

      <div className="grid gap-x-6 gap-y-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        {data.length < 2 ? (
          <p className="py-6 text-sm text-muted">Takibe yeni başladık. Grafik, yarından itibaren çizilmeye başlayacak.</p>
        ) : (
          <div>
            <div className="h-64 lg:h-80" role="img" aria-label={`Son ${days} günün mağazalara göre fiyat grafiği`}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} accessibilityLayer={false} margin={{ top: 8, right: 18, bottom: 0, left: 0 }}>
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
                    content={({ active: open, label }) => {
                      const i = open ? data.findIndex((r) => r.t === Number(label)) : -1;
                      return i < 0 ? null : <DayCard rows={data} index={i} stores={list} color={color} focus={active} />;
                    }}
                  />
                  {lines.map((s) => {
                    const c = color.get(s.id)!;
                    const faded = active !== null && s.id !== active;
                    return (
                      <Line
                        key={s.id}
                        dataKey={`s${s.id}`}
                        name={s.name}
                        type="stepAfter"
                        stroke={c}
                        strokeWidth={s.id === active ? 3.5 : 2.5}
                        opacity={faded ? 0.25 : 1}
                        dot={({ key, cx, cy, index }) => <Mark key={key} cx={cx} cy={cy} index={index} id={s.id} rows={data} fill={c} faded={faded} />}
                        activeDot={{ r: 4, fill: c, stroke: "var(--c-bg)", strokeWidth: 2 }}
                        isAnimationActive={false}
                      />
                    );
                  })}
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-1.5 text-xs text-muted">▼ fiyatın düştüğü, ▲ arttığı gün</p>
          </div>
        )}

        {/* Renk anahtarı + dönem özeti: dokununca o mağazanın çizgisi öne çıkar */}
        <div>
          <p className="mb-1 flex min-h-9 items-center justify-between gap-2 text-xs text-muted">
            {active === null ? "Çizgisini öne çıkarmak için mağazaya dokunun" : `Yalnızca ${name.get(active)} öne çıkıyor`}
            {active !== null && (
              <button type="button" onClick={() => setFocus(null)} className="tab min-h-9 shrink-0 px-3 py-1 text-xs">
                Hepsini göster
              </button>
            )}
          </p>
          <ul className="border-t border-line">
            {list.map((s) => (
              <li key={s.id} className="border-b border-line">
                <button
                  type="button"
                  aria-pressed={s.id === active}
                  onClick={() => setFocus(s.id === active ? null : s.id)}
                  className={`flex min-h-12 w-full cursor-pointer items-center gap-2.5 px-1 py-1.5 text-left text-sm transition-opacity hover:opacity-100 ${active === null || s.id === active ? "" : "opacity-55"}`}
                >
                  <span aria-hidden className="h-7 w-2 shrink-0 rounded-full" style={{ background: color.get(s.id) }} />
                  <StoreLogo name={s.name} size="sm" />
                  <span className="min-w-0 flex-1 truncate font-bold text-ink">{s.name}</span>
                  <span className="flex shrink-0 flex-col items-end leading-tight">
                    {s.trend.price === null ? (
                      <span className="text-muted">Stokta yok</span>
                    ) : (
                      <span className="font-extrabold text-ink">{formatPrice(s.trend.price)}</span>
                    )}
                    {s.trend.price !== null && <Trend t={s.trend} />}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <PriceLog rows={data} stores={active === null ? list : list.filter((s) => s.id === active)} />
    </div>
  );
}

/** Grafikte dokunulan günün fiyatları: ucuzdan pahalıya, her satır çizgisinin rengiyle. */
function DayCard({ rows, index, stores, color, focus }: { rows: ChartRow[]; index: number; stores: Store[]; color: Map<number, string>; focus: number | null }) {
  const items = stores
    .map((s) => ({ ...s, price: rows[index][`s${s.id}`] ?? null, prev: index ? (rows[index - 1][`s${s.id}`] ?? null) : null }))
    .filter((s): s is typeof s & { price: number } => s.price !== null)
    .sort((a, b) => a.price - b.price);
  return (
    <div className="rounded-xl border border-line bg-[var(--c-card-solid)] px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-bold text-muted">{day(rows[index].t)}</p>
      <ul className="grid gap-1">
        {items.map((s) => (
          <li key={s.id} className={`flex items-center gap-2 ${focus === null || focus === s.id ? "" : "opacity-55"}`}>
            <span aria-hidden className="h-1 w-3.5 shrink-0 rounded-full" style={{ background: color.get(s.id) }} />
            <span className="flex-1 text-muted">{s.name}</span>
            <span className="font-extrabold text-ink">
              {s.prev !== null && s.prev !== s.price && (
                <span className={s.price < s.prev ? "text-drop" : "text-price"}>
                  <span aria-hidden>{s.price < s.prev ? "▼" : "▲"}</span>
                  <span className="sr-only">{s.price < s.prev ? "düştü" : "arttı"}</span>{" "}
                </span>
              )}
              {formatPrice(s.price)}
            </span>
          </li>
        ))}
      </ul>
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
 * Fiyat değişim tablosu: öne çıkarılan mağaza (yoksa hepsi), yalnızca değişen günler, en yeni üstte.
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

      <>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span>En yeni değişiklik üstte</span>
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
    </details>
  );
}
