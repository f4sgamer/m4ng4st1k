import Link from "next/link";
import { adminPublishers } from "@/db/admin";
import { AdminForm } from "@/components/AdminForm";
import { addPublisher, setPublisher } from "../islemler";
import { requireAdmin } from "@/lib/auth";

export default async function Page() {
  await requireAdmin();
  return (
    <>
      <div className="mb-6"><AdminForm action={addPublisher} submit="Ekle"><label><span className="adm-lab">Yeni yayınevi</span><input name="ad" maxLength={80} className="adm-in w-64" /></label></AdminForm></div>
      <div className="overflow-x-auto"><table className="adm">
        <thead><tr><th>Yayınevi</th><th>Durum</th><th>Seri</th><th>Eşleşmeyen ürün</th><th /></tr></thead>
        <tbody>{(await adminPublishers()).map((p) => (
          <tr key={p.id}><td>{p.allowed && p.series ? <Link href={`/yayinevi/${p.slug}`} className="underline">{p.name}</Link> : p.name}</td><td>{p.allowed ? "Açık" : "Kapalı"}</td><td>{p.series}</td><td>{p.waiting}</td>
            <td><AdminForm key={String(p.allowed)} action={setPublisher} submit={p.allowed ? "Kapat" : "Aç"} plain values={{ id: p.id, acik: p.allowed ? 0 : 1 }} /></td></tr>
        ))}</tbody>
      </table></div>
    </>
  );
}
