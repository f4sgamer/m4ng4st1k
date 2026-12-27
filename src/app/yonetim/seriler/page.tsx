import Link from "next/link";
import { adminSeries, PER } from "@/db/admin";
import { AdminForm } from "@/components/AdminForm";
import { AdminDrawer } from "@/components/AdminShell";
import { AdminTabs, Pager, pickTab } from "@/components/AdminTabs";
import { SHELF_ORDER } from "@/lib/shelf";
import { saveSeries } from "../islemler";
import { requireAdmin } from "@/lib/auth";

const STATUS: Record<string, string> = { ongoing: "Sürüyor", completed: "Tamamlandı", hiatus: "Ara verdi" };
const StatusOptions = () => Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>);

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const p = await searchParams;
  const page = Math.max(1, Math.min(9999, Number(p.sayfa) || 1));
  const q = typeof p.q === "string" ? p.q.trim().slice(0, 80) : "";
  const tab = pickTab(p.sekme, ["eksik", "tumu"] as const);
  const list = await adminSeries(q, page, tab === "tumu");
  const total = list[0]?.total ?? 0;
  const url = (n: number) => `/yonetim/seriler?${new URLSearchParams({ ...(tab === "tumu" ? { sekme: tab } : {}), ...(q ? { q } : {}), sayfa: String(n) })}`;
  return (
    <div className="space-y-4">
      <AdminTabs base="/yonetim/seriler" active={q ? "" : tab} tabs={[{ key: "eksik", label: "Bilgisi eksik" }, { key: "tumu", label: "Tüm seriler" }]} />
      <div className="yp-bar justify-between">
        <form className="yp-search">
          <input type="search" name="q" defaultValue={q} key={q} placeholder="Tüm serilerde ada göre ara" aria-label="Seri ara" className="adm-in" />
          <button type="submit" className="glass-btn">Ara</button>
        </form>
        <p className="text-muted">{total} seri{q && <> · <Link href="/yonetim/seriler" className="book-a">Aramayı temizle</Link></>}</p>
      </div>

      <div className="yp-table">
        <table className="adm">
          <thead><tr><th>Seri</th><th>Yayınevi</th><th>Özet</th><th>Raf</th><th>Türkiye</th><th>Japonya</th><th>Anime sonrası</th><th /></tr></thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id}>
                <td className="font-semibold"><Link href={`/seri/${s.slug}`} target="_blank" className="hover:underline">{s.title}</Link></td>
                <td className="text-muted">{s.publisher}</td>
                <td>{s.description ? <span className="line-clamp-1 max-w-72 text-muted">{s.description}</span> : <span className="mag-badge mag-badge-yl">Yok</span>}</td>
                <td>{!s.shelf || s.shelf === "Diğer" ? <span className="mag-badge mag-badge-yl">{s.shelf ?? "Yok"}</span> : s.shelf}</td>
                <td className="whitespace-nowrap">{STATUS[s.status] ?? s.status}</td>
                <td className="whitespace-nowrap">{s.jpStatus ? STATUS[s.jpStatus] : "–"}{s.jpVolumes ? `, ${s.jpVolumes} cilt` : ""}</td>
                <td className="whitespace-nowrap">{s.animeResumeVolume ? `${s.animeResumeVolume}. cilt` : "–"}</td>
                <td className="num">
                  <AdminDrawer label="Düzenle" title={s.title}>
                    <AdminForm action={saveSeries} submit="Kaydet" values={{ id: s.id }} className="yp-fields">
                      <label className="yp-wide">
                        <span className="adm-lab">Özet</span>
                        <textarea name="ozet" rows={7} maxLength={1200} defaultValue={s.description ?? ""} className="adm-in w-full" />
                      </label>
                      <label>
                        <span className="adm-lab">Raf</span>
                        <input name="raf" list="raflar" maxLength={40} defaultValue={s.shelf ?? ""} className="adm-in w-full" />
                        {/* Çekmece modal olduğundan liste de içinde durur */}
                        <datalist id="raflar">{SHELF_ORDER.map((r) => <option key={r} value={r} />)}</datalist>
                      </label>
                      <label>
                        <span className="adm-lab">Türkiye durumu</span>
                        <select name="durum" defaultValue={s.status} className="adm-in w-full"><StatusOptions /></select>
                      </label>
                      <label>
                        <span className="adm-lab">Japonya durumu</span>
                        <select name="jp_durum" defaultValue={s.jpStatus ?? ""} className="adm-in w-full"><option value="">Bilinmiyor</option><StatusOptions /></select>
                      </label>
                      <label>
                        <span className="adm-lab">Japonya cilt sayısı</span>
                        <input name="jp_cilt" type="number" min={1} max={500} defaultValue={s.jpVolumes ?? ""} className="adm-in w-full" />
                      </label>
                      <label>
                        <span className="adm-lab">Animeden sonra başlanacak cilt</span>
                        <input name="anime_cilt" type="number" min={1} max={500} defaultValue={s.animeResumeVolume ?? ""} className="adm-in w-full" />
                      </label>
                      <label className="yp-wide">
                        <span className="adm-lab">Anime devam notu</span>
                        <textarea name="anime_not" rows={3} maxLength={1200} defaultValue={s.animeNote ?? ""} placeholder="1. sezon 4. ciltte biter" className="adm-in w-full" />
                      </label>
                    </AdminForm>
                  </AdminDrawer>
                </td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={8} className="text-muted">{q ? "Bu ada uyan seri yok." : "Bilgisi eksik seri yok."}</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={total} per={PER} url={url} />
    </div>
  );
}
