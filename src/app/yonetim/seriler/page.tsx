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
    <>
      <form className="mb-2 flex gap-3"><input name="q" defaultValue={q} placeholder="Seri adı ara" aria-label="Seri ara" className="adm-in w-64" /><button className="cursor-pointer text-sm underline">Ara</button></form>
      <p className="mb-4 text-sm text-muted">{q ? `${total} sonuç` : `Özeti olmayan veya “Diğer” rafındaki ${total} seri`}</p>
      <ul>{list.map((s) => (
        <li key={s.id} className="border-b border-line py-4">
          <p className="mb-2"><Link href={`/seri/${s.slug}`} className="font-semibold underline underline-offset-4">{s.title}</Link> <span className="text-sm text-muted">{s.publisher}</span></p>
          <AdminForm action={saveSeries} submit="Kaydet" values={{ id: s.id }} className="flex flex-wrap items-end gap-4">
            <label className="min-w-72 flex-1"><span className="adm-lab">Özet</span><textarea name="ozet" rows={2} maxLength={400} defaultValue={s.description ?? ""} className="adm-in w-full" /></label>
            <label><span className="adm-lab">Raf</span><input name="raf" list="raflar" maxLength={40} defaultValue={s.shelf ?? ""} className="adm-in w-36" /></label>
            <label><span className="adm-lab">TR Durum</span><select name="durum" defaultValue={s.status} className="adm-in"><option value="ongoing">Sürüyor</option><option value="completed">Tamamlandı</option><option value="hiatus">Ara verdi</option></select></label>
            <label><span className="adm-lab">JP Durum</span><select name="jp_durum" defaultValue={s.jpStatus ?? ""} className="adm-in"><option value="">—</option><option value="ongoing">Sürüyor</option><option value="completed">Tamamlandı</option><option value="hiatus">Ara verdi</option></select></label>
            <label><span className="adm-lab">JP Cilt</span><input name="jp_cilt" type="number" min={1} max={500} defaultValue={s.jpVolumes ?? ""} className="adm-in w-20" /></label>
            <label><span className="adm-lab">Anime devam cildi</span><input name="anime_cilt" type="number" min={1} max={500} defaultValue={s.animeResumeVolume ?? ""} className="adm-in w-24" /></label>
            <label className="min-w-64 flex-1"><span className="adm-lab">Anime devam notu</span><input name="anime_not" maxLength={240} defaultValue={s.animeNote ?? ""} placeholder="1. Sezon 4. ciltte biter..." className="adm-in w-full" /></label>
          </AdminForm>
        </li>
      ))}</ul>
      <datalist id="raflar">{SHELF_ORDER.map((r) => <option key={r} value={r} />)}</datalist>
      <p className="mt-6 flex gap-6 text-sm">{page > 1 && <Link href={url(page - 1)} className="underline">Önceki</Link>}{page * PER < total && <Link href={url(page + 1)} className="underline">Sonraki</Link>}</p>
    </>
  );
}
