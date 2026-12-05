import Link from "next/link";
import { adminMails, adminStores, adminTotals } from "@/db/admin";
import { mailReady } from "@/lib/mail";
import { requireAdmin } from "@/lib/auth";

export default async function Page() {
  await requireAdmin();
  const [t, stores, mails] = await Promise.all([adminTotals(), adminStores(), adminMails()]);
  const NAMES: Record<string, string> = { running: "Sürüyor", success: "Başarılı", partial: "Eksik", failed: "Başarısız" };
  const MAIL: Record<string, string> = { pending: "Bekliyor", sent: "Gönderildi", failed: "Gönderilemedi" };
  const cells: [string, number | string][] = [
    ["Üye", t.users],
    ["Doğrulanmış", t.verified],
    ["Bekleyen alarm", t.alerts],
    ["Gerçekleşen alarm", t.hits],
    ["Mağazaya tıklama (7 gün)", t.clicks7],
    ["Pazaryeri tıklama (7 gün)", t.partnerClicks7],
    ["Toplam tıklama", t.clicks + t.partnerClicks],
    ["Bekleyen e-posta", t.mailWait],
  ];
  const hasNotice = t.pending > 0 || t.nosum > 0 || !mailReady();
  return (
    <div className="space-y-8">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cells.map(([k, v]) => (
          <div key={k} className="mag-panel p-4">
            <dt className="text-xs font-bold text-muted">{k}</dt>
            <dd className="mt-1 font-display text-2xl text-ink">{v}</dd>
          </div>
        ))}
      </dl>

      {hasNotice && (
        <div className="mag-panel flex flex-wrap items-center gap-x-5 gap-y-2 border-l-4 border-l-accent2 p-4 text-sm font-medium">
          {t.pending > 0 && (
            <Link href="/yonetim/eslesmeler" className="book-a">
              {t.pending} ürün eşleşme onayı bekliyor →
            </Link>
          )}
          {t.nosum > 0 && (
            <Link href="/yonetim/seriler" className="book-a">
              {t.nosum} serinin özeti yok →
            </Link>
          )}
          {!mailReady() && (
            <span className="mag-badge mag-badge-yl">E-posta gönderimi kapalı: SMTP_URL ve MAIL_FROM ayarlanmamış</span>
          )}
        </div>
      )}

      <section className="space-y-3">
        <h2 className="mag-section-h2">Taramalar</h2>
        <div className="mag-panel overflow-x-auto p-4">
          <table className="adm">
            <thead>
              <tr>
                <th>Mağaza</th>
                <th>Son çalışma</th>
                <th>Sonuç</th>
                <th>Görülen</th>
                <th>Değişen</th>
                <th>Hata</th>
                <th>7 günde sorunlu</th>
                <th>Eşleşen / ürün</th>
                <th>Stokta</th>
                <th>30 gün tıklama</th>
              </tr>
            </thead>
            <tbody>
              {stores.map((s) => (
                <tr key={s.id}>
                  <td className="font-bold">
                    {s.name}
                    {!s.active && <span className="ml-1.5 mag-badge mag-badge-muted">Kapalı</span>}
                  </td>
                  <td className="whitespace-nowrap text-xs text-muted">{s.started ?? "Hiç"}</td>
                  <td>
                    {s.status && (
                      <span
                        className={`mag-badge ${
                          s.status === "success"
                            ? "mag-badge-ok"
                            : s.status === "failed"
                              ? "mag-badge-new"
                              : s.status === "running"
                                ? "mag-badge-info"
                                : "mag-badge-yl"
                        }`}
                      >
                        {NAMES[s.status] ?? s.status}
                      </span>
                    )}
                    {s.lastError && (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-xs font-bold text-price">Son hata</summary>
                        <p className="mt-1 max-w-sm break-words text-xs text-muted">{s.lastError}</p>
                      </details>
                    )}
                  </td>
                  <td>{s.seen}</td>
                  <td>{s.updated}</td>
                  <td className={(s.errors ?? 0) > 0 ? "font-bold text-price" : ""}>{s.errors}</td>
                  <td>{s.failed7}</td>
                  <td className="whitespace-nowrap">{s.matched} / {s.listings}</td>
                  <td>{s.inStock}</td>
                  <td className="font-bold">{s.clicks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="mag-section-h2">Son E-postalar</h2>
        {mails.length ? (
          <div className="mag-panel overflow-x-auto p-4">
            <table className="adm">
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Konu</th>
                  <th>Durum</th>
                  <th>Deneme</th>
                  <th>Hata</th>
                </tr>
              </thead>
              <tbody>
                {mails.map((m) => (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap text-xs text-muted">{m.at}</td>
                    <td className="font-medium">{m.subject}</td>
                    <td>
                      <span
                        className={`mag-badge ${
                          m.status === "sent"
                            ? "mag-badge-ok"
                            : m.status === "failed"
                              ? "mag-badge-new"
                              : "mag-badge-yl"
                        }`}
                      >
                        {MAIL[m.status] ?? m.status}
                      </span>
                    </td>
                    <td>{m.attempts}</td>
                    <td className="max-w-sm break-words text-xs text-price">{m.error}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mag-panel p-5 text-sm text-muted">Henüz e-posta yok.</p>
        )}
      </section>
    </div>
  );
}
