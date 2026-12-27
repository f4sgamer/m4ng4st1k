import Link from "next/link";

export type AdminTab = { key: string; label: string; count?: number };

/** ?sekme= ile çalışan sayfa içi sekmeler; ilk sekme varsayılandır. */
export function AdminTabs({ base, tabs, active }: { base: string; tabs: readonly AdminTab[]; active: string }) {
  return (
    <nav className="yp-tabs" aria-label="Sayfa bölümleri">
      {tabs.map((t, i) => (
        <Link key={t.key} href={i ? `${base}?sekme=${t.key}` : base} aria-current={t.key === active ? "page" : undefined}>
          {t.label}
          {Boolean(t.count) && <span className="yp-n">{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

export const pickTab = <K extends string>(v: unknown, keys: readonly K[]): K => (keys.includes(v as K) ? (v as K) : keys[0]);

export function Stats({ items }: { items: [label: string, value: React.ReactNode, note?: string][] }) {
  return (
    <dl className="yp-stats">
      {items.map(([k, v, note]) => (
        <div key={k}><dt>{k}</dt><dd>{v}{note && <small>{note}</small>}</dd></div>
      ))}
    </dl>
  );
}

export function Pager({ page, total, per, url }: { page: number; total: number; per: number; url: (n: number) => string }) {
  const last = Math.max(1, Math.ceil(total / per));
  if (last < 2 && page < 2) return null;
  return (
    <nav className="yp-bar" aria-label="Sayfalar">
      {page > 1 && <Link href={url(page - 1)} className="glass-btn">Önceki</Link>}
      <span className="text-muted">Sayfa {page} / {last}</span>
      {page < last && <Link href={url(page + 1)} className="glass-btn">Sonraki</Link>}
    </nav>
  );
}
