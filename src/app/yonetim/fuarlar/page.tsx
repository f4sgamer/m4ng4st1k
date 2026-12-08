import Link from "next/link";
import { AdminForm } from "@/components/AdminForm";
import { requireAdmin } from "@/lib/auth";
import { adminFairs, FAIR_KINDS, fairStatus, formatFairDates, type Fair } from "@/lib/fairs";
import { deleteFair, saveFair } from "../islemler";

export const dynamic = "force-dynamic";

function FairFields({ f }: { f?: Fair }) {
  return (
    <>
      <label className="w-full sm:min-w-64 sm:flex-1">
        <span className="adm-lab">Fuar adı *</span>
        <input name="ad" required maxLength={160} defaultValue={f?.name} className="adm-in w-full" placeholder="Bursa Kitap Fuarı" />
      </label>
      <label className="w-full sm:w-auto">
        <span className="adm-lab">Tür</span>
        <select name="tur" defaultValue={f?.kind ?? "kitap"} className="adm-in w-full sm:w-auto">
          {Object.entries(FAIR_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label className="w-full sm:w-40">
        <span className="adm-lab">Şehir *</span>
        <input name="sehir" required maxLength={60} defaultValue={f?.city} className="adm-in w-full" />
      </label>
      <label className="w-full sm:min-w-64 sm:flex-1">
        <span className="adm-lab">Mekân *</span>
        <input name="mekan" required maxLength={200} defaultValue={f?.venue} className="adm-in w-full" placeholder="Tüyap Fuar ve Kongre Merkezi" />
      </label>
      <label className="w-full">
        <span className="adm-lab">Açık adres (haritada aranır)</span>
        <input name="adres" maxLength={300} defaultValue={f?.address ?? ""} className="adm-in w-full" placeholder="Mahalle, cadde, no, ilçe / il" />
      </label>
      <label className="w-full sm:w-auto">
        <span className="adm-lab">Başlangıç</span>
        <input name="basla" type="date" defaultValue={f?.startDate ?? ""} className="adm-in w-full sm:w-auto" />
      </label>
      <label className="w-full sm:w-auto">
        <span className="adm-lab">Bitiş</span>
        <input name="bitis" type="date" defaultValue={f?.endDate ?? ""} className="adm-in w-full sm:w-auto" />
      </label>
      <label className="w-full sm:min-w-56 sm:flex-1">
        <span className="adm-lab">Düzenleyen</span>
        <input name="duzenleyen" maxLength={160} defaultValue={f?.organizer ?? ""} className="adm-in w-full" />
      </label>
      <label className="w-full sm:min-w-56 sm:flex-1">
        <span className="adm-lab">Resmî site</span>
        <input name="site" type="url" maxLength={500} defaultValue={f?.website ?? ""} className="adm-in w-full" placeholder="https://" />
      </label>
      <label className="w-full">
        <span className="adm-lab">Not (saat, konuk, tarih durumu…)</span>
        <input name="not" maxLength={500} defaultValue={f?.note ?? ""} className="adm-in w-full" />
      </label>
      <label className="w-full sm:w-56">
        <span className="adm-lab">Bilgi kaynağı</span>
        <input name="kaynak" maxLength={120} defaultValue={f?.sourceName ?? ""} className="adm-in w-full" placeholder="TÜYAP Fuar Takvimi" />
      </label>
      <label className="w-full sm:min-w-56 sm:flex-1">
        <span className="adm-lab">Kaynak bağlantısı</span>
        <input name="kaynakUrl" type="url" maxLength={500} defaultValue={f?.sourceUrl ?? ""} className="adm-in w-full" placeholder="https://" />
      </label>
      <label className="flex min-h-10 items-center gap-2 text-sm font-semibold">
        <input type="checkbox" name="dogrulandi" value="1" defaultChecked={f?.verified ?? false} className="size-4 accent-accent2" />
        Resmî kaynakla doğrulandı
      </label>
      {f && (
        <label className="flex min-h-10 items-center gap-2 text-sm font-semibold">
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
    <div className="space-y-8">
      <p className="mag-panel border-l-4 border-l-accent2 p-4 text-sm text-muted">
        Fuarlar <Link href="/haberler?kategori=fuar" className="book-a">Haberler › Anime Fuarları</Link> sayfasındaki fuar takviminde listelenir. Tarihi açıklanmamış fuarlar
        “Tarih henüz açıklanmadı” olarak gösterilir. Bitişinden bir yıl geçen fuarlar sitede otomatik gizlenir; yeni yılın tarihi
        açıklanınca kaydı güncelleyebilir veya yeni kayıt ekleyebilirsin. Tarihleri resmî duyurudan doğrulamadan “doğrulandı” işaretleme.
      </p>

      <section className="mag-panel space-y-4 p-5">
        <h2 className="mag-section-h2">Yeni fuar / etkinlik ekle</h2>
        <AdminForm action={saveFair} submit="Ekle" className="flex flex-wrap items-end gap-4">
          <FairFields />
        </AdminForm>
      </section>

      <ul className="space-y-4">
        {fairs.map((f) => {
          const st = fairStatus(f);
          return (
            <li key={f.id} className="mag-panel space-y-3 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-extrabold">{f.name}</h2>
                <span className={`mag-badge ${st === "past" ? "mag-badge-muted" : "mag-badge-ok"}`}>{STATUS_LABEL[st]}</span>
                {!f.active && <span className="mag-badge mag-badge-muted">Gizli</span>}
                <span className="text-xs font-semibold text-muted">{formatFairDates(f.startDate, f.endDate)} · {f.city}</span>
              </div>
              <AdminForm action={saveFair} submit="Kaydet" values={{ id: f.id }} className="flex flex-wrap items-end gap-4">
                <FairFields f={f} />
              </AdminForm>
              <AdminForm action={deleteFair} submit="Sil" variant="danger" values={{ id: f.id }} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
