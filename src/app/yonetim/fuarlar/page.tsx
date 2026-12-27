import Link from "next/link";
import { AdminForm } from "@/components/AdminForm";
import { AdminDrawer, AdminRowFilter } from "@/components/AdminShell";
import { requireAdmin } from "@/lib/auth";
import { adminFairs, FAIR_KINDS, fairStatus, formatFairDates, type Fair } from "@/lib/fairs";
import { deleteFair, saveFair } from "../islemler";

export const dynamic = "force-dynamic";

function FairFields({ f }: { f?: Fair }) {
  return (
    <>
      <label className="yp-wide">
        <span className="adm-lab">Fuar adı *</span>
        <input name="ad" required maxLength={160} defaultValue={f?.name} className="adm-in w-full" placeholder="Bursa Kitap Fuarı" />
      </label>
      <label>
        <span className="adm-lab">Tür</span>
        <select name="tur" defaultValue={f?.kind ?? "kitap"} className="adm-in w-full">
          {Object.entries(FAIR_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label>
        <span className="adm-lab">Şehir *</span>
        <input name="sehir" required maxLength={60} defaultValue={f?.city} className="adm-in w-full" />
      </label>
      <label className="yp-wide">
        <span className="adm-lab">Mekân *</span>
        <input name="mekan" required maxLength={200} defaultValue={f?.venue} className="adm-in w-full" placeholder="Tüyap Fuar ve Kongre Merkezi" />
      </label>
      <label className="yp-wide">
        <span className="adm-lab">Açık adres (haritada aranır)</span>
        <input name="adres" maxLength={300} defaultValue={f?.address ?? ""} className="adm-in w-full" placeholder="Mahalle, cadde, no, ilçe / il" />
      </label>
      <label>
        <span className="adm-lab">Başlangıç</span>
        <input name="basla" type="date" defaultValue={f?.startDate ?? ""} className="adm-in w-full" />
      </label>
      <label>
        <span className="adm-lab">Bitiş</span>
        <input name="bitis" type="date" defaultValue={f?.endDate ?? ""} className="adm-in w-full" />
      </label>
      <label className="yp-wide">
        <span className="adm-lab">Düzenleyen</span>
        <input name="duzenleyen" maxLength={160} defaultValue={f?.organizer ?? ""} className="adm-in w-full" />
      </label>
      <label className="yp-wide">
        <span className="adm-lab">Resmî site</span>
        <input name="site" type="url" maxLength={500} defaultValue={f?.website ?? ""} className="adm-in w-full" placeholder="https://" />
      </label>
      <label className="yp-wide">
        <span className="adm-lab">Not (saat, konuk, tarih durumu…)</span>
        <input name="not" maxLength={500} defaultValue={f?.note ?? ""} className="adm-in w-full" />
      </label>
      <label>
        <span className="adm-lab">Bilgi kaynağı</span>
        <input name="kaynak" maxLength={120} defaultValue={f?.sourceName ?? ""} className="adm-in w-full" placeholder="TÜYAP Fuar Takvimi" />
      </label>
      <label className="yp-wide">
        <span className="adm-lab">Kaynak bağlantısı</span>
        <input name="kaynakUrl" type="url" maxLength={500} defaultValue={f?.sourceUrl ?? ""} className="adm-in w-full" placeholder="https://" />
      </label>
      <label className="yp-wide flex items-center gap-2">
        <input type="checkbox" name="dogrulandi" value="1" defaultChecked={f?.verified ?? false} className="size-4 accent-accent2" />
        Resmî kaynakla doğrulandı
      </label>
      {f && (
        <label className="yp-wide flex items-center gap-2">
          <input type="checkbox" name="aktif" value="1" defaultChecked={f.active} className="size-4 accent-accent2" />
          Sitede göster
        </label>
      )}
    </>
  );
}

const STATUS_LABEL = { ongoing: "Devam ediyor", upcoming: "Yaklaşan", past: "Geçti", tba: "Tarih yok" } as const;

export default async function Page() {
  await requireAdmin();
  const fairs = await adminFairs();
  return (
    <div className="space-y-4">
      <div className="yp-bar justify-between">
        <div className="yp-bar">
          <AdminRowFilter target="fuarlar" placeholder="Ad veya şehre göre süz" />
          <span className="text-muted">{fairs.length} kayıt</span>
          <Link href="/anime-fuarlari" target="_blank" className="book-a">Sitede gör</Link>
        </div>
        <AdminDrawer label="Fuar ekle" title="Yeni fuar veya etkinlik" primary>
          <AdminForm action={saveFair} submit="Ekle" reset className="yp-fields"><FairFields /></AdminForm>
        </AdminDrawer>
      </div>
      <div className="yp-table">
        <table className="adm" id="fuarlar">
          <thead><tr><th>Fuar</th><th>Şehir</th><th>Tarih</th><th>Durum</th><th>Kaynak</th><th /></tr></thead>
          <tbody>
            {fairs.map((f) => {
              const st = fairStatus(f);
              return (
                <tr key={f.id} data-ara={`${f.name} ${f.city}`}>
                  <td className="font-semibold">{f.name} {!f.active && <span className="mag-badge mag-badge-muted">Gizli</span>}</td>
                  <td>{f.city}</td>
                  <td className="whitespace-nowrap">{formatFairDates(f.startDate, f.endDate)}</td>
                  <td><span className={`mag-badge ${st === "past" ? "mag-badge-muted" : st === "tba" ? "mag-badge-yl" : "mag-badge-ok"}`}>{STATUS_LABEL[st]}</span></td>
                  <td>{f.verified ? "Doğrulandı" : <span className="mag-badge mag-badge-yl">Doğrulanmadı</span>}</td>
                  <td>
                    <div className="flex justify-end gap-2">
                      <AdminDrawer label="Düzenle" title={f.name}>
                        <AdminForm action={saveFair} submit="Kaydet" values={{ id: f.id }} className="yp-fields"><FairFields f={f} /></AdminForm>
                      </AdminDrawer>
                      <AdminForm action={deleteFair} submit="Sil" variant="danger" confirm={`${f.name} silinsin mi?`} values={{ id: f.id }} />
                    </div>
                  </td>
                </tr>
              );
            })}
            {!fairs.length && <tr><td colSpan={6} className="text-muted">Henüz fuar yok.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="max-w-3xl text-xs text-muted">
        Tarihi açıklanmayan fuarlar sitede “Tarih henüz açıklanmadı” diye görünür. Bitişinden bir yıl geçen fuarlar kendiliğinden gizlenir.
        Tarihi resmî duyurudan kontrol etmeden “doğrulandı” işaretleme.
      </p>
    </div>
  );
}
