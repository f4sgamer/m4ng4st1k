"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { WishlistRow } from "@/lib/mine";
import { formatPrice, volumeName } from "@/lib/text";
import { Cover } from "../Cover";
import { sendOp } from "./api";

type Sort = "seri" | "fiyat";

/** İstek listesi: "Aldım" cildi rafa taşır, "Çıkar" listeden siler. */
export function WishList({ items }: { items: WishlistRow[] }) {
  const router = useRouter();
  const [sort, setSort] = useState<Sort>("seri");
  const [gone, setGone] = useState<Set<number>>(new Set());
  const [err, setErr] = useState<string | null>(null);
  const list = items.filter((w) => !gone.has(w.volumeId));
  const priced = list.filter((w) => w.price !== null);
  const shown = sort === "seri" ? list : [...list].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || 0);

  const act = async (w: WishlistRow, own: boolean) => {
    setErr(null);
    setGone((p) => new Set(p).add(w.volumeId));
    const e = await sendOp(own ? { op: "own", volumeId: w.volumeId, on: true } : { op: "wish", volumeId: w.volumeId, on: false });
    if (e) {
      setErr(e);
      setGone((p) => {
        const n = new Set(p);
        n.delete(w.volumeId);
        return n;
      });
      return;
    }
    router.refresh();
  };

  if (!list.length) {
    return (
      <div className="lib-empty">
        <p>İstek listen boş. Bir cildin sayfasında “İstek listeme ekle”ye bas ya da rafındaki bir serinin eksiklerini toplu ekle.</p>
        <Link href="/ara?sirala=indirim" className="btn-primary mt-4 text-sm">İndirimdeki ciltlere bak</Link>
      </div>
    );
  }
  return (
    <section aria-labelledby="istek-baslik">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="mr-auto">
          <h2 id="istek-baslik" className="mag-section-h2">İstek listen</h2>
          {priced.length > 0 && (
            <p className="mt-0.5 text-sm text-muted">
              Stoktaki {priced.length} cildin en ucuz toplamı <b className="text-ink">{formatPrice(priced.reduce((a, w) => a + w.price!, 0))}</b>
            </p>
          )}
        </div>
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sırala" className="mag-select">
          <option value="seri">Seriye göre</option>
          <option value="fiyat">Ucuzdan pahalıya</option>
        </select>
      </div>
      {err && <p role="alert" className="mb-3 text-sm font-bold text-price">{err}</p>}
      <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
        {shown.map((w) => (
          <li key={w.volumeId} className="flex flex-col">
            <Link href={`/manga/${w.slug}`} prefetch={false} className="mag-it flex-1">
              <div className="mag-cv">
                <Cover title={w.title} number={w.number} url={w.cover} fillContainer small sizes="(max-width: 640px) 46vw, 190px" out={w.price === null} hideOut />
                {w.isAllTimeLow && <span className="mag-badge mag-badge-drop absolute top-0 right-0 z-10">En düşük fiyatı</span>}
              </div>
              <h3 className="line-clamp-2 text-sm">{volumeName(w.title, w.number, w.label)}</h3>
              <span className="mag-pr text-lg">{w.price !== null ? formatPrice(w.price) : <span className="mag-sm font-sans text-sm font-bold">Stokta yok</span>}</span>
              {w.store && <span className="mag-sm truncate text-xs">{w.store}</span>}
            </Link>
            <div className="mt-2 flex gap-1.5">
              <button type="button" onClick={() => void act(w, true)} className="btn-primary !min-h-9 flex-1 !px-2 text-xs">Aldım</button>
              <button type="button" onClick={() => void act(w, false)} className="glass-btn !min-h-9 !px-2.5 text-xs" aria-label={`${volumeName(w.title, w.number, w.label)} istek listesinden çıkar`}>Çıkar</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
