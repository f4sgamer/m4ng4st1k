import type { Metadata } from "next";
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { AutoRefresh } from "@/components/AutoRefresh";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Trafik" };

// İstanbul (UTC+3) gününe göre gruplama.
const DAY = sql`((created_at AT TIME ZONE 'UTC') + interval '3 hours')::date`;
const TODAY = sql`((now() AT TIME ZONE 'UTC') + interval '3 hours')::date`;

type Count = { label: string; n: number };
const DEVICE: Record<string, string> = { mobile: "Mobil", desktop: "Masaüstü", tablet: "Tablet" };
const fmt = (n: number) => n.toLocaleString("tr-TR");

export default async function Page() {
  await requireAdmin();
  const [[sum], daily, live, pages, refs, devices] = await Promise.all([
    rows<{ active: number; today_v: number; today_pv: number; yday_v: number; week_v: number; month_pv: number }>(sql`
      SELECT
        (SELECT count(DISTINCT visitor)::int FROM page_views WHERE created_at > now() - interval '5 minutes') AS active,
        (SELECT count(DISTINCT visitor)::int FROM page_views WHERE ${DAY} = ${TODAY}) AS today_v,
        (SELECT count(*)::int FROM page_views WHERE ${DAY} = ${TODAY}) AS today_pv,
        (SELECT count(DISTINCT visitor)::int FROM page_views WHERE ${DAY} = ${TODAY} - 1) AS yday_v,
        (SELECT coalesce(sum(v), 0)::int FROM (SELECT count(DISTINCT visitor) AS v FROM page_views
           WHERE created_at > now() - interval '8 days' AND ${DAY} > ${TODAY} - 7 GROUP BY ${DAY}) d) AS week_v,
        (SELECT count(*)::int FROM page_views WHERE created_at > now() - interval '30 days') AS month_pv`),
    rows<{ day: string; v: number; pv: number }>(sql`
      SELECT to_char(${DAY}, 'YYYY-MM-DD') AS day, count(DISTINCT visitor)::int AS v, count(*)::int AS pv
      FROM page_views WHERE created_at > now() - interval '31 days' AND ${DAY} > ${TODAY} - 30
      GROUP BY 1 ORDER BY 1`),
    rows<Count>(sql`
      SELECT path AS label, count(DISTINCT visitor)::int AS n FROM page_views
      WHERE created_at > now() - interval '5 minutes' GROUP BY path ORDER BY n DESC LIMIT 15`),
    rows<Count>(sql`
      SELECT path AS label, count(*)::int AS n FROM page_views
      WHERE created_at > now() - interval '7 days' GROUP BY path ORDER BY n DESC LIMIT 20`),
    rows<Count>(sql`
      SELECT coalesce(referrer, 'Doğrudan / bilinmiyor') AS label, count(DISTINCT visitor)::int AS n FROM page_views
      WHERE created_at > now() - interval '7 days' GROUP BY 1 ORDER BY n DESC LIMIT 15`),
    rows<Count>(sql`
      SELECT device AS label, count(DISTINCT visitor)::int AS n FROM page_views
      WHERE created_at > now() - interval '7 days' GROUP BY 1 ORDER BY n DESC`),
  ]);

  // Boş günleri de göster (son 30 gün).
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const todayStr = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
  const days = Array.from({ length: 30 }, (_, i) => {
    const day = new Date(Date.parse(todayStr) - (29 - i) * 86_400_000).toISOString().slice(0, 10);
    return byDay.get(day) ?? { day, v: 0, pv: 0 };
  });
  const max = Math.max(1, ...days.map((d) => d.pv));

  const cells: [string, number][] = [
    ["Şu an sitede (son 5 dk)", sum.active],
    ["Bugün ziyaretçi", sum.today_v],
    ["Bugün sayfa görüntüleme", sum.today_pv],
    ["Dün ziyaretçi", sum.yday_v],
    ["Son 7 gün ziyaretçi", sum.week_v],
    ["Son 30 gün görüntüleme", sum.month_pv],
  ];

  return (
    <div className="min-w-0 space-y-8">
      <AutoRefresh seconds={30} />
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 [&>div]:min-w-0">
        {cells.map(([k, v], i) => (
          <div key={k} className={`mag-panel p-4 ${i === 0 ? "border-l-4 border-l-accent2" : ""}`}>
            <dt className="text-xs font-bold text-muted">
              {i === 0 && <span className="mr-1.5 inline-block size-2 animate-pulse rounded-full bg-green-500 align-middle" />}
              {k}
            </dt>
            <dd className="mt-1 font-display text-xl text-ink sm:text-2xl">{fmt(v)}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted">
        Sayfa her 30 saniyede bir kendini yeniler. Botlar ve yönetim sayfaları sayılmaz. Çerez veya IP saklanmaz; ziyaretçi her gün
        bir kez sayılır, bu yüzden "Son 7 gün ziyaretçi" günlük tekil ziyaretçilerin toplamıdır.
      </p>

      <section className="mag-panel min-w-0 p-4">
        <h2 className="font-display text-lg text-ink">Son 30 gün</h2>
        <div className="mt-4 flex h-40 items-end gap-1" role="img" aria-label="Son 30 günün günlük sayfa görüntüleme grafiği">
          {days.map((d) => (
            <div key={d.day} className="flex h-full flex-1 flex-col justify-end" title={`${d.day}: ${d.v} ziyaretçi, ${d.pv} görüntüleme`}>
              <div className="flex w-full flex-col justify-end rounded-t bg-accent2/30" style={{ height: `${(d.pv / max) * 100}%` }}>
                <div className="w-full rounded-t bg-accent2" style={{ height: d.pv ? `${(d.v / d.pv) * 100}%` : 0}} />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-muted">
          <span>{days[0].day.slice(5)}</span>
          <span>Koyu: ziyaretçi · Açık: görüntüleme</span>
          <span>Bugün</span>
        </div>
        <div className="mt-4 max-h-72 overflow-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr><th className="py-1">Gün</th><th className="py-1 text-right">Ziyaretçi</th><th className="py-1 text-right">Görüntüleme</th></tr>
            </thead>
            <tbody>
              {[...days].reverse().map((d) => (
                <tr key={d.day} className="border-t border-line">
                  <td className="py-1">{new Date(`${d.day}T12:00:00Z`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "short" })}</td>
                  <td className="py-1 text-right font-bold">{fmt(d.v)}</td>
                  <td className="py-1 text-right">{fmt(d.pv)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <List title="Şu an görüntülenen sayfalar" unit="kişi" items={live} empty="Son 5 dakikada ziyaret yok." link />
        <List title="En çok görüntülenen sayfalar (7 gün)" unit="görüntüleme" items={pages} empty="Henüz kayıt yok." link />
        <List title="Nereden geliyorlar (7 gün)" unit="ziyaretçi" items={refs} empty="Henüz kayıt yok." />
        <List title="Cihaz (7 gün)" unit="ziyaretçi" items={devices.map((d) => ({ ...d, label: DEVICE[d.label] ?? d.label }))} empty="Henüz kayıt yok." />
      </div>
    </div>
  );
}

function List({ title, unit, items, empty, link }: { title: string; unit: string; items: Count[]; empty: string; link?: boolean }) {
  const top = Math.max(1, ...items.map((i) => i.n));
  return (
    <section className="mag-panel min-w-0 p-4">
      <h2 className="font-display text-base text-ink">{title}</h2>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-1.5 text-sm">
          {items.map((i) => (
            <li key={i.label} className="relative overflow-hidden rounded px-2 py-1">
              <span className="absolute inset-y-0 left-0 bg-accent2/15" style={{ width: `${(i.n / top) * 100}%` }} />
              <span className="relative flex min-w-0 justify-between gap-3">
                {link ? (
                  <a href={i.label} target="_blank" rel="noreferrer" className="min-w-0 truncate hover:underline">{i.label}</a>
                ) : (
                  <span className="min-w-0 truncate">{i.label}</span>
                )}
                <span className="shrink-0 font-bold" title={unit}>{fmt(i.n)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
