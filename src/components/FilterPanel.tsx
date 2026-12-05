"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Option } from "@/db/queries";
import { activeCount, CLEAR, filterUrl, type Filters } from "@/lib/filters";
import { StoreLogo } from "./StoreLogo";

type Opts = { yayinevi: Option[]; tur: Option[]; magaza: Option[]; kargo: boolean };

function Group({ title, name, options, selected, open, showStoreLogo }: { title: string; name: string; options: Option[]; selected: string[]; open?: boolean; showStoreLogo?: boolean }) {
  if (!options.length) return null;
  return (
    <details open={open || selected.length > 0} className="border-b-2 border-[var(--mag-border)] py-3">
      <summary className="flex min-h-10 cursor-pointer items-center font-extrabold">{title}</summary>
      <div className="mt-1 space-y-0.5 pr-2 lg:max-h-64 lg:overflow-y-auto">
        {options.map((o) => (
          <label key={o.slug} className="flex min-h-11 cursor-pointer items-center gap-2 py-1.5 text-sm hover:text-accent2 md:min-h-9">
            <input type="checkbox" name={name} value={o.slug} defaultChecked={selected.includes(o.slug)} className="size-4 shrink-0 accent-(--c-accent)" />
            {showStoreLogo && <StoreLogo slug={o.slug} name={o.name} size="xs" />}
            <span className="min-w-0 flex-1 truncate font-medium">{o.name}</span>
            <span className="shrink-0 text-xs font-bold text-muted">{o.n}</span>
          </label>
        ))}
      </div>
    </details>
  );
}

const Check = ({ name, on, children }: { name: string; on: boolean; children: React.ReactNode }) => (
  <label className="flex min-h-11 cursor-pointer items-center gap-2.5 py-1.5 text-sm hover:text-accent2 md:min-h-9">
    <input type="checkbox" name={name} value="1" defaultChecked={on} className="size-4 shrink-0 accent-(--c-accent)" />
    <span className="font-medium">{children}</span>
  </label>
);

/** Masaüstünde keskin dergi kenar çubuğu, mobilde MobileBar (z-45) üstünde açılan z-[60] çekmece. */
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
  return (
    <aside className="lg:w-64 lg:shrink-0">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="glass-btn mb-4 w-full justify-between px-4 text-sm sm:w-auto lg:hidden"
      >
        <span>Filtrele{n > 0 ? ` (${n} seçili)` : ""}</span>
        <span aria-hidden>▾</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[55] bg-black/60 lg:hidden"
          onClick={() => setOpen(false)}
          aria-hidden
        />
      )}

      <form
        action="/ara"
        aria-label="Filtreler"
        className={`${
          open
            ? "mag-drawer fixed inset-x-0 bottom-0 z-[60] flex max-h-[88dvh] flex-col p-5"
            : "hidden"
        } lg:mag-panel lg:static lg:z-auto lg:block lg:max-h-none lg:p-5`}
      >
        {f.q && <input type="hidden" name="q" value={f.q} />}
        {f.sort !== "populer" && <input type="hidden" name="sirala" value={f.sort} />}

        <div className="flex items-center justify-between border-b-2 border-[var(--mag-border)] pb-3">
          <h2 className="font-display text-xl">Filtreler</h2>
          <div className="flex items-center gap-3">
            {n > 0 && <Link href={filterUrl(f, CLEAR)} className="book-a text-xs">Temizle</Link>}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Filtreleri kapat"
              className="glass-btn h-11 w-11 p-0 text-lg lg:hidden"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pt-2">
          <fieldset className="border-b-2 border-[var(--mag-border)] pb-3">
            <legend className="sr-only">Hızlı filtreler</legend>
            <Check name="stok" on={f.stok}>Stokta olanlar</Check>
            {(opts.kargo || f.kargo) && <Check name="kargo" on={f.kargo}>Kargo bedava</Check>}
            <Check name="dip" on={f.dip}>Gerçek indirimdekiler</Check>
            <Check name="yenistok" on={f.yenistok}>Stoka geri dönenler</Check>
            <Check name="bitti" on={f.bitti}>Tamamlanmış seri</Check>
          </fieldset>
          <fieldset className="border-b-2 border-[var(--mag-border)] py-3">
            <legend className="float-left mb-2 w-full text-sm font-extrabold">Fiyat aralığı (TL)</legend>
            <div className="clear-both grid grid-cols-2 gap-2">
              <input name="min" inputMode="numeric" defaultValue={f.min ?? ""} placeholder="En az" aria-label="En az fiyat" className="mag-input w-full" />
              <input name="max" inputMode="numeric" defaultValue={f.max ?? ""} placeholder="En çok" aria-label="En çok fiyat" className="mag-input w-full" />
            </div>
          </fieldset>
          <Group title="Tür" name="tur" options={opts.tur} selected={f.tur} open />
          <Group title="Yayınevi" name="yayinevi" options={opts.yayinevi} selected={f.yayinevi} />
          <Group title="Mağaza" name="magaza" options={opts.magaza} selected={f.magaza} showStoreLogo />
        </div>

        <button type="submit" className="btn-primary mt-4 w-full shrink-0 text-sm">
          Sonuçları göster
        </button>
      </form>
    </aside>
  );
}
