import { adminStores } from "@/db/admin";
import { AdminForm } from "@/components/AdminForm";
import { saveStore } from "../islemler";
import { requireAdmin } from "@/lib/auth";

export default async function Page() {
  await requireAdmin();
  return (
    <>
      <p className="mb-6 max-w-2xl text-sm text-muted">Kapatılan mağaza taranmaz ve fiyatları sitede görünmez. Ortaklık şablonunda {"{url}"} yerine ürün adresi konur. Yeni mağaza, kod tarafında bir bağdaştırıcı yazılınca burada kendiliğinden belirir.</p>
      <ul>{(await adminStores()).map((s) => (
        <li key={s.id} className="border-b border-line py-5">
          <h2 className="mb-3 font-semibold">{s.name} <a href={s.homepage} target="_blank" rel="noopener noreferrer" className="text-sm font-normal text-muted underline">{new URL(s.homepage).host}</a></h2>
          <AdminForm action={saveStore} submit="Kaydet" values={{ id: s.id }} className="flex flex-wrap items-end gap-4">
            <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="acik" value="1" defaultChecked={s.active} className="size-4" />Açık</label>
            <label><span className="adm-lab">Kargo (TL)</span><input name="kargo" className="adm-in w-24" defaultValue={s.fee === null ? "" : s.fee / 100} placeholder="bilinmiyor" /></label>
            <label><span className="adm-lab">Bedava kargo sınırı (TL)</span><input name="bedava" className="adm-in w-28" defaultValue={s.free === null ? "" : s.free / 100} /></label>
            <label><span className="adm-lab">İstek aralığı (sn)</span><input name="aralik" className="adm-in w-20" defaultValue={s.interval / 1000} /></label>
            <label className="min-w-64 flex-1"><span className="adm-lab">Ortaklık bağlantısı şablonu</span><input name="sablon" className="adm-in w-full" maxLength={500} defaultValue={s.tpl ?? ""} placeholder="https://…?hedef={url}" /></label>
          </AdminForm>
        </li>
      ))}</ul>
    </>
  );
}
