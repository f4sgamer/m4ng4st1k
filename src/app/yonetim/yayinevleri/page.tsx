import Link from "next/link";
import { adminPublishers } from "@/db/admin";
import { AdminForm } from "@/components/AdminForm";
import { addPublisher, setPublisher } from "../islemler";
import { requireAdmin } from "@/lib/auth";

export default async function Page() {
  await requireAdmin();
  return (
    <div className="space-y-6">
      <div className="mag-panel p-5">
        <AdminForm action={addPublisher} submit="Ekle" className="flex flex-wrap items-end gap-3">
          <label className="w-full sm:w-64">
            <span className="adm-lab">Yeni yayınevi</span>
            <input name="ad" maxLength={80} className="adm-in w-full" placeholder="Yayınevi adı" />
          </label>
        </AdminForm>
      </div>
      <div className="mag-panel overflow-x-auto p-4">
        <table className="adm">
          <thead>
            <tr>
              <th>Yayınevi</th>
              <th>Durum</th>
              <th>Seri</th>
              <th>Eşleşmeyen ürün</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {(await adminPublishers()).map((p) => (
              <tr key={p.id}>
                <td className="font-bold">
                  {p.allowed && p.series ? (
                    <Link href={`/yayinevi/${p.slug}`} className="underline underline-offset-2 hover:text-accent2">{p.name}</Link>
                  ) : p.name}
                </td>
                <td>
                  <span className={`mag-badge ${p.allowed ? "mag-badge-ok" : "mag-badge-muted"}`}>
                    {p.allowed ? "Açık" : "Kapalı"}
                  </span>
                </td>
                <td>{p.series}</td>
                <td>{p.waiting}</td>
                <td>
                  <AdminForm key={String(p.allowed)} action={setPublisher} submit={p.allowed ? "Kapat" : "Aç"} plain values={{ id: p.id, acik: p.allowed ? 0 : 1 }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
