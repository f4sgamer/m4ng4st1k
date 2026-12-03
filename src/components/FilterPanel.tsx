"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Option } from "@/db/queries";
import { activeCount, CLEAR, filterUrl, type Filters } from "@/lib/filters";

type Opts = { yayinevi: Option[]; tur: Option[]; magaza: Option[]; kargo: boolean };

function Group({ title, name, options, selected, open }: { title: string; name: string; options: Option[]; selected: string[]; open?: boolean }) {
  if (!options.length) return null;
  return (
    <details open={open || selected.length > 0} className="border-b border-line py-3">
      <summary className="cursor-pointer font-semibold">{title}</summary>
      <div className="mt-2 space-y-0.5 pr-3 lg:max-h-64 lg:overflow-y-auto">
        {options.map((o) => (
          <label key={o.slug} className="flex cursor-pointer items-center gap-2.5 py-1.5 text-sm hover:text-accent">
            <input type="checkbox" name={name} value={o.slug} defaultChecked={selected.includes(o.slug)} className="size-4 accent-(--c-accent)" />
            <span className="flex-1">{o.name}</span><span className="text-muted">{o.n}</span>
          </label>
        ))}
      </div>
    </details>
  );
}

const Check = ({ name, on, children }: { name: string; on: boolean; children: React.ReactNode }) => (
  <label className="flex cursor-pointer items-center gap-2.5 py-1.5 text-sm hover:text-accent">
    <input type="checkbox" name={name} value="1" defaultChecked={on} className="size-4 accent-(--c-accent)" />{children}
  </label>
);

/** Masaüstünde kenar çubuğu, mobilde alttan açılan sayfa. JavaScript olmadan da form olarak çalışır. */
export function FilterPanel({ f, opts }: { f: Filters; opts: Opts }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("filtre-ac", show);
    addEventListener("keydown", esc);
    if (location.hash === "#filtre") setOpen(true);
    return () => { removeEventListener("filtre-ac", show); removeEventListener("keydown", esc); };
  }, []);
  const n = activeCount(f);
  const price = "w-full rounded-xl border border-line bg-bg px-3 py-2 text-base md:text-sm";
  return (
    <aside className="lg:w-64 lg:shrink-0">
      <button type="button" onClick={() => setOpen(true)} className="glass-pill mb-5 cursor-pointer px-4 py-2 text-sm font-semibold lg:hidden">
        Filtrele{n > 0 && ` (${n})`}
      </button>
      {open && <div className="fixed inset-0 z-30 bg-black/55 backdrop-blur-xs lg:hidden" onClick={() => setOpen(false)} />}
      <form action="/ara" aria-label="Filtreler"
        className={`${open ? "fixed inset-x-0 bottom-0 z-40 flex max-h-[85dvh] flex-col rounded-t-3xl border-t border-line bg-(--c-card-solid) p-5 shadow-2xl" : "hidden"} lg:glass lg:static lg:z-auto lg:block lg:max-h-none lg:p-5`}>
        {f.q && <input type="hidden" name="q" value={f.q} />}
        {f.sort !== "populer" && <input type="hidden" name="sirala" value={f.sort} />}
        <div className="flex items-center justify-between pb-2">
          <h2 className="font-display text-xl font-semibold">Filtreler</h2>
          {n > 0 && <Link href={filterUrl(f, CLEAR)} className="book-a text-xs">Temizle</Link>}
          <button type="button" onClick={() => setOpen(false)} aria-label="Filtreleri kapat" className="grid size-10 cursor-pointer place-items-center rounded-full text-2xl text-ink hover:bg-black/8 lg:hidden dark:hover:bg-white/12">×</button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <fieldset className="border-b border-line pb-3">
            <legend className="sr-only">Hızlı filtreler</legend>
            <Check name="stok" on={f.stok}>Stokta olanlar</Check>
            {(opts.kargo || f.kargo) && <Check name="kargo" on={f.kargo}>Kargo bedava</Check>}
            <Check name="dip" on={f.dip}>Gerçek indirimdekiler</Check>
            <Check name="yenistok" on={f.yenistok}>Stoka geri dönenler</Check>
            <Check name="bitti" on={f.bitti}>Tamamlanmış seri</Check>
          </fieldset>
          <fieldset className="border-b border-line py-3">
            <legend className="float-left mb-2 w-full font-semibold">Fiyat aralığı (TL)</legend>
            <div className="clear-both flex items-center gap-2">
              <input name="min" inputMode="numeric" defaultValue={f.min ?? ""} placeholder="En az" aria-label="En az fiyat" className={price} />
              <input name="max" inputMode="numeric" defaultValue={f.max ?? ""} placeholder="En çok" aria-label="En çok fiyat" className={price} />
            </div>
          </fieldset>
          <Group title="Tür" name="tur" options={opts.tur} selected={f.tur} open />
          <Group title="Yayınevi" name="yayinevi" options={opts.yayinevi} selected={f.yayinevi} />
          <Group title="Mağaza" name="magaza" options={opts.magaza} selected={f.magaza} />
        </div>
        <button className="btn-primary mt-4 w-full shrink-0 py-2.5 text-sm">Sonuçları göster</button>
      </form>
    </aside>
  );
}
