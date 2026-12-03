import Link from "next/link";
import { adminSponsoredSlots, adminStores } from "@/db/admin";
import { AdminForm } from "@/components/AdminForm";
import { addSponsored, deleteSponsored, saveStore } from "../islemler";
import { requireAdmin } from "@/lib/auth";

export default async function Page() {
  await requireAdmin();
  const [stores, slots] = await Promise.all([adminStores(), adminSponsoredSlots()]);
  const today = new Date().toISOString().slice(0, 10);
  const nextMonth = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  return (
    <>
      <p className="mb-6 max-w-2xl text-sm text-muted">
        Kapatılan mağaza taranmaz ve fiyatları sitede görünmez. Ortaklık şablonunda <code className="font-mono">{"https://partner/?u={url}"}</code> veya <code className="font-mono">?utm_source=mangastik</code> biçimleri kullanılabilir. Amazon.com.tr, Trendyol ve Hepsiburada ortaklık kodları için{" "}
        <Link href="/yonetim/ortaklik" className="underline font-semibold text-ink">Ortaklık sekmesine</Link> geç.
      </p>
      <ul>{stores.map((s) => (
        <li key={s.id} className="border-b border-line py-5">
          <h2 className="mb-3 font-semibold">{s.name} <a href={s.homepage} target="_blank" rel="noopener noreferrer" className="text-sm font-normal text-muted underline">{new URL(s.homepage).host}</a></h2>
          <AdminForm action={saveStore} submit="Kaydet" values={{ id: s.id }} className="flex flex-wrap items-end gap-4">
            <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="acik" value="1" defaultChecked={s.active} className="size-4" />Açık</label>
            <label><span className="adm-lab">Kargo (TL)</span><input name="kargo" className="adm-in w-24" defaultValue={s.fee === null ? "" : s.fee / 100} placeholder="bilinmiyor" /></label>
            <label><span className="adm-lab">Bedava kargo sınırı (TL)</span><input name="bedava" className="adm-in w-28" defaultValue={s.free === null ? "" : s.free / 100} /></label>
            <label><span className="adm-lab">İstek aralığı (sn)</span><input name="aralik" className="adm-in w-20" defaultValue={s.interval / 1000} /></label>
            <label className="min-w-64 flex-1"><span className="adm-lab">Ortaklık bağlantısı şablonu</span><input name="sablon" className="adm-in w-full" maxLength={500} defaultValue={s.tpl ?? ""} placeholder="https://…?u={url} veya ?utm_source=mangastik" /></label>
          </AdminForm>
        </li>
      ))}</ul>

      <section className="mt-10 border-t border-line pt-6">
        <h2 className="mb-2 text-lg font-semibold">Sponsorlu mağaza alanları</h2>
        <p className="mb-4 text-sm text-muted">Aktif sponsorlu mağazalar ana sayfada ve cilt teklif listesinde açıkça “Sponsorlu” etiketiyle gösterilir.</p>
        <AdminForm action={addSponsored} submit="Sponsorlu ekle" className="mb-6 flex flex-wrap items-end gap-4">
          <label><span className="adm-lab">Mağaza</span><select name="magaza" className="adm-in">{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label><span className="adm-lab">Yerleşim</span><select name="alan" defaultValue="all" className="adm-in"><option value="all">Ana sayfa + Cilt</option><option value="home">Yalnızca Ana sayfa</option><option value="volume">Yalnızca Cilt</option></select></label>
          <label><span className="adm-lab">Başlangıç</span><input name="basla" type="date" defaultValue={today} className="adm-in" /></label>
          <label><span className="adm-lab">Bitiş</span><input name="bitis" type="date" defaultValue={nextMonth} className="adm-in" /></label>
        </AdminForm>
        {slots.length > 0 ? (
          <ul className="divide-y divide-line border-t border-line">
            {slots.map((sp) => (
              <li key={sp.id} className="flex flex-wrap items-center justify-between gap-4 py-3 text-sm">
                <span><b>{sp.store}</b> · {sp.placement} · {sp.starts} – {sp.ends}</span>
                <AdminForm action={deleteSponsored} submit="Kaldır" values={{ id: sp.id }} />
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">Tanımlı sponsorlu alan yok.</p>}
      </section>
    </>
  );
}
