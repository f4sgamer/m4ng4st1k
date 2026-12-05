import Link from "next/link";
import { adminSeries, PER } from "@/db/admin";
import { AdminForm } from "@/components/AdminForm";
import { SHELF_ORDER } from "@/lib/shelf";
import { saveSeries } from "../islemler";
import { requireAdmin } from "@/lib/auth";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const p = await searchParams;
  const page = Math.max(1, Math.min(9999, Number(p.sayfa) || 1));
  const q = typeof p.q === "string" ? p.q.trim().slice(0, 80) : "";
  const list = await adminSeries(q, page);
  const total = list[0]?.total ?? 0;
  const url = (n: number) => `/yonetim/seriler?sayfa=${n}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form className="mag-sf w-full max-w-md">
          <input name="q" defaultValue={q} placeholder="Seri adı ara" aria-label="Seri ara" />
          <button type="submit">Ara</button>
        </form>
        <p className="text-sm font-semibold text-muted">
          {q ? `${total} sonuç` : `Özeti olmayan veya “Diğer” rafındaki ${total} seri`}
        </p>
      </div>

      <ul className="space-y-4">
        {list.map((s) => (
          <li key={s.id} className="mag-panel p-4 sm:p-5">
            <p className="mb-3 flex flex-wrap items-baseline gap-2">
              <Link href={`/seri/${s.slug}`} className="text-base font-extrabold underline underline-offset-4 hover:text-accent2">{s.title}</Link>
              <span className="mag-badge mag-badge-muted">{s.publisher}</span>
            </p>
            <AdminForm action={saveSeries} submit="Kaydet" values={{ id: s.id }} className="flex flex-wrap items-end gap-4">
              <label className="w-full sm:min-w-72 sm:flex-1">
                <span className="adm-lab">Özet</span>
                <textarea name="ozet" rows={2} maxLength={1200} defaultValue={s.description ?? ""} className="adm-in w-full" />
              </label>
              <label className="w-full sm:w-36">
                <span className="adm-lab">Raf</span>
                <input name="raf" list="raflar" maxLength={40} defaultValue={s.shelf ?? ""} className="adm-in w-full" />
              </label>
              <label className="w-full sm:w-auto">
                <span className="adm-lab">TR Durum</span>
                <select name="durum" defaultValue={s.status} className="adm-in w-full sm:w-auto">
                  <option value="ongoing">Sürüyor</option>
                  <option value="completed">Tamamlandı</option>
                  <option value="hiatus">Ara verdi</option>
                </select>
              </label>
              <label className="w-full sm:w-auto">
                <span className="adm-lab">JP Durum</span>
                <select name="jp_durum" defaultValue={s.jpStatus ?? ""} className="adm-in w-full sm:w-auto">
                  <option value="">—</option>
                  <option value="ongoing">Sürüyor</option>
                  <option value="completed">Tamamlandı</option>
                  <option value="hiatus">Ara verdi</option>
                </select>
              </label>
              <label className="w-24">
                <span className="adm-lab">JP Cilt</span>
                <input name="jp_cilt" type="number" min={1} max={500} defaultValue={s.jpVolumes ?? ""} className="adm-in w-full" />
              </label>
              <label className="w-28">
                <span className="adm-lab">Anime cildi</span>
                <input name="anime_cilt" type="number" min={1} max={500} defaultValue={s.animeResumeVolume ?? ""} className="adm-in w-full" />
              </label>
              <label className="w-full sm:min-w-64 sm:flex-1">
                <span className="adm-lab">Anime devam notu</span>
                <textarea name="anime_not" rows={2} maxLength={1200} defaultValue={s.animeNote ?? ""} placeholder="1. Sezon 4. ciltte biter..." className="adm-in w-full" />
              </label>
            </AdminForm>
          </li>
        ))}
      </ul>

      <datalist id="raflar">{SHELF_ORDER.map((r) => <option key={r} value={r} />)}</datalist>

      {(page > 1 || page * PER < total) && (
        <div className="flex items-center gap-3 pt-2">
          {page > 1 && <Link href={url(page - 1)} className="glass-btn">← Önceki</Link>}
          {page * PER < total && <Link href={url(page + 1)} className="glass-btn">Sonraki →</Link>}
        </div>
      )}
    </div>
  );
}
