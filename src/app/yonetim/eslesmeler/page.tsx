import Link from "next/link";
import { adminMatches, PER } from "@/db/admin";
import { AdminForm } from "@/components/AdminForm";
import { formatPrice, volumeName } from "@/lib/text";
import { approve, approveBySlug, reject } from "../islemler";
import { requireAdmin } from "@/lib/auth";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const p = await searchParams;
  const page = Math.max(1, Math.min(9999, Number(p.sayfa) || 1));
  const alone = p.adaysiz === "1";
  const list = await adminMatches(!alone, page);
  const total = list[0]?.total ?? 0;
  const url = (n: number) => `/yonetim/eslesmeler?sayfa=${n}${alone ? "&adaysiz=1" : ""}`;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Eşleşme görünümü" className="mag-tabs">
          <Link href="/yonetim/eslesmeler" aria-current={!alone ? "page" : undefined} className={`tab text-xs sm:text-sm ${!alone ? "tab-on" : ""}`}>
            Adayı olanlar
          </Link>
          <Link href="/yonetim/eslesmeler?adaysiz=1" aria-current={alone ? "page" : undefined} className={`tab text-xs sm:text-sm ${alone ? "tab-on" : ""}`}>
            Adayı olmayanlar
          </Link>
        </nav>
        <span className="mag-badge mag-badge-yl">{total} ürün</span>
      </div>

      <ul className="space-y-4">
        {list.map((l) => (
          <li key={l.id} className="mag-panel p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <a href={/^https:/.test(l.url) ? l.url : "#"} target="_blank" rel="noopener noreferrer nofollow" className="font-extrabold underline underline-offset-4 hover:text-accent2">
                {l.title}
              </a>
              <span className="mag-price text-base text-price">{formatPrice(l.price)}</span>
            </div>
            <p className="mt-1 text-xs font-semibold text-muted">{l.store} · {l.publisher}</p>

            {l.candidates.length > 0 && (
              <div className="mt-3 space-y-2 border-t-2 border-line pt-3">
                {l.candidates.map((c) => (
                  <div key={c.volumeId} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <Link href={`/manga/${c.slug}`} target="_blank" className="font-bold underline underline-offset-2 hover:text-accent2">
                      {volumeName(c.title, c.number, c.label)}
                    </Link>
                    <span className="mag-badge mag-badge-info">%{Math.round(c.score * 100)}</span>
                    <span className="text-xs text-muted">
                      {c.publisher}{c.price !== null && <> · sitede <b className="mag-price text-ink">{formatPrice(c.price)}</b></>}{c.reasons?.length ? ` · ${c.reasons.join(", ")}` : ""}
                    </span>
                    <AdminForm action={approve} submit="Bu cilt" plain values={{ ilan: l.id, cilt: c.volumeId }} />
                  </div>
                ))}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-end gap-x-5 gap-y-2 border-t border-line pt-3">
              <AdminForm action={approveBySlug} submit="Eşleştir" plain values={{ ilan: l.id }} className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                <input name="adres" aria-label="Cilt adresi" placeholder="Başka cilt: sayfa adresini yapıştır" className="adm-in w-full sm:w-72" />
              </AdminForm>
              <AdminForm action={reject} submit="Manga değil / reddet" plain values={{ ilan: l.id }} />
            </div>
          </li>
        ))}
      </ul>

      {(page > 1 || page * PER < total) && (
        <div className="flex items-center gap-3 pt-2">
          {page > 1 && <Link href={url(page - 1)} className="glass-btn">← Önceki</Link>}
          {page * PER < total && <Link href={url(page + 1)} className="glass-btn">Sonraki →</Link>}
        </div>
      )}
    </div>
  );
}
