"use client";
import { useActionState, useEffect, useState } from "react";
import { approveBySlug, type Result } from "@/app/yonetim/islemler";
import type { SearchSuggestion } from "@/db/queries";
import { volumeName } from "@/lib/text";

/**
 * Bekleyen bir ürünü katalogdaki başka bir cilde arayıp tek tıkla bağlama kutusu.
 * Ana kartı kalabalıklaştırmamak için açılır/kapanır tutulur.
 */
export function QuickVolumeLink({ listingId }: { listingId: number }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [volumes, setVolumes] = useState<SearchSuggestion["volumes"]>([]);
  const [selectedSlug, setSelectedSlug] = useState("");
  const [st, run, pending] = useActionState<Result, FormData>(approveBySlug, {});

  useEffect(() => {
    if (!open) return;
    const trimmed = q.trim();
    if (trimmed.length < 2 || trimmed.includes("/manga/")) {
      setVolumes([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/ara/oneri?q=${encodeURIComponent(trimmed)}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? (r.json() as Promise<SearchSuggestion>) : null))
        .then((d) => setVolumes(d?.volumes ?? []))
        .catch(() => {});
    }, 180);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [open, q]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="cursor-pointer text-xs font-bold text-muted underline underline-offset-4 hover:text-ink"
      >
        Başka bir cilde elle bağla ▾
      </button>
    );
  }

  return (
    <div className="mt-2 rounded-2xl border border-line bg-bg/50 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-extrabold text-ink">Katalogdan cilt ara veya /manga/... linki yapıştır</p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="cursor-pointer text-xs font-bold text-muted hover:text-ink"
        >
          Kapat ✕
        </button>
      </div>

      <form action={run} className="mt-2 flex flex-wrap items-center gap-2">
        <input type="hidden" name="ilan" value={listingId} />
        <input
          name="adres"
          value={selectedSlug || q}
          onChange={(e) => {
            setSelectedSlug("");
            setQ(e.target.value);
          }}
          placeholder="Ör: Berserk 1 veya /manga/berserk-cilt-1"
          aria-label="Cilt ara veya adres yapıştır"
          className="adm-in w-full sm:flex-1"
        />
        <button type="submit" disabled={pending || !(selectedSlug || q.trim())} className="btn-primary text-xs disabled:opacity-50">
          {pending ? "Bağlanıyor…" : "Bağla"}
        </button>
        {(st.error ?? st.ok) && (
          <span role="status" className={`w-full text-xs font-bold ${st.error ? "text-price" : "text-drop"}`}>
            {st.error ?? st.ok}
          </span>
        )}
      </form>

      {volumes.length > 0 && (
        <ul className="mt-2 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
          {volumes.slice(0, 6).map((v) => (
            <li key={v.slug}>
              <button
                type="button"
                onClick={() => {
                  setSelectedSlug(v.slug);
                  setVolumes([]);
                }}
                className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs font-bold hover:rounded-xl bg-[var(--mag-yl-bg)] hover:text-[var(--mag-yl-ink)]"
              >
                <span className="truncate">{volumeName(v.title, v.number, v.label)}</span>
                <span className="shrink-0 font-mono text-[11px] opacity-70">{v.slug}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
