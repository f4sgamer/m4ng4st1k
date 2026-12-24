"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { ShelfRow } from "@/lib/mine";
import { fold, formatPrice, volumeShort } from "@/lib/text";
import { Cover } from "../Cover";
import { sendOp } from "./api";

const SORTS = { yakin: "Bitmeye en yakın", ucuz: "Tamamlaması en ucuz", alfabe: "Alfabetik" } as const;
type Sort = keyof typeof SORTS;

/** Eksik ciltler: seri seri, en ucuz fiyatlarıyla. Fuarda ya da kitapçıda alınan cilt buradan tek dokunuşla rafa geçer. */
export function MissingList({ list }: { list: ShelfRow[] }) {
  const router = useRouter();
  const [sort, setSort] = useState<Sort>("yakin");
  const [stockOnly, setStockOnly] = useState(false);
  const [q, setQ] = useState("");
  const [got, setGot] = useState<Set<number>>(new Set());
  const [err, setErr] = useState<string | null>(null);

  const rows = useMemo(() => {
    const words = fold(q).split(" ").filter(Boolean);
    return list
      .filter((s) => s.missing.length && words.every((w) => fold(s.title).includes(w)))
      .map((s) => {
        const priced = s.missing.filter((m) => m.price !== null);
        return { ...s, show: stockOnly ? priced : s.missing, priced: priced.length, sum: priced.reduce((a, m) => a + m.price!, 0) };
      })
      .filter((s) => s.show.length)
      .sort((a, b) =>
        sort === "alfabe" ? a.title.localeCompare(b.title, "tr")
        : sort === "ucuz" ? (a.priced === a.missing.length ? a.sum : Infinity) - (b.priced === b.missing.length ? b.sum : Infinity) || a.sum - b.sum || 0
        : a.missing.length - b.missing.length || a.title.localeCompare(b.title, "tr"),
      );
  }, [list, q, sort, stockOnly]);

  const take = async (id: number) => {
    setErr(null);
    setGot((p) => new Set(p).add(id));
    const e = await sendOp({ op: "own", volumeId: id, on: true });
    if (e) {
      setErr(e);
      setGot((p) => {
        const n = new Set(p);
        n.delete(id);
        return n;
      });
      return;
    }
    router.refresh();
  };

  if (!list.some((s) => s.missing.length)) {
    return <p className="lib-empty">Rafındaki serilerin çıkan bütün ciltleri sende.</p>;
  }
  return (
    <section aria-labelledby="eksikler-baslik">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 id="eksikler-baslik" className="mag-section-h2 mr-auto">Eksik ciltlerin</h2>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Seri ara" aria-label="Eksiklerde seri ara" className="mag-input min-w-0 flex-1 sm:w-44 sm:flex-none" />
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sırala" className="mag-select">
          {(Object.keys(SORTS) as Sort[]).map((k) => <option key={k} value={k}>{SORTS[k]}</option>)}
        </select>
        <button type="button" aria-pressed={stockOnly} onClick={() => setStockOnly((v) => !v)} className="lib-chip">Yalnızca stokta</button>
      </div>
      {err && <p role="alert" className="mb-3 text-sm font-bold text-price">{err}</p>}
      {!rows.length && <p className="lib-empty">Bu seçime uyan eksik cilt yok.</p>}
      <ul className="space-y-4">
        {rows.map((s) => (
          <li key={s.id} className="mag-panel p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 className="font-display text-lg">
                <Link href={`/seri/${s.slug}`} className="hover:underline">{s.title}</Link>
              </h3>
              <p className="text-xs font-bold text-muted">
                {s.owned} / {s.total} cilt{s.favorite && " · favori"}
                {s.priced > 0 && <span className="mag-price ml-2 text-base text-ink">{formatPrice(s.sum)}</span>}
                {s.priced > 0 && s.priced < s.missing.length && <span className="ml-1">({s.missing.length - s.priced} cilt stokta yok)</span>}
              </p>
            </div>
            <div className="read-bar read-bar-own mb-4"><i style={{ transform: `scaleX(${s.owned / Math.max(1, s.total)})` }} /></div>
            <ul className="no-scrollbar -mx-1 flex gap-3.5 overflow-x-auto px-1 pt-2 pb-1">
              {s.show.map((m) => (
                <li key={m.id} className="flex w-28 shrink-0 flex-col">
                  <Link href={`/manga/${m.slug}`} prefetch={false} className="mag-it flex-1">
                    <div className="mag-cv">
                      <Cover title={s.title} number={m.number} url={m.cover} fillContainer small sizes="112px" out={m.price === null} hideOut />
                      {got.has(m.id) && <span className="stamp" aria-hidden>Rafta</span>}
                    </div>
                    <h3 className="!mt-2 text-xs">{volumeShort(m.number, m.label)}</h3>
                    <span className="mag-pr !text-base">{m.price !== null ? formatPrice(m.price) : <span className="mag-sm font-sans text-xs font-bold">Stokta yok</span>}</span>
                    {m.store && <span className="mag-sm truncate text-[11px]">{m.store}</span>}
                  </Link>
                  <button type="button" disabled={got.has(m.id)} onClick={() => void take(m.id)} className="glass-btn mt-2 !min-h-9 text-xs">Aldım</button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
