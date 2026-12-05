import Link from "next/link";
import { StoreLogo } from "@/components/StoreLogo";
import { adminMails, adminStores, adminTotals } from "@/db/admin";
import { getAiSettings } from "@/ingest/ai-matcher";
import { getAiConfig } from "@/lib/ai-config";
import { mailReady } from "@/lib/mail";
import { requireAdmin } from "@/lib/auth";

export default async function Page() {
  await requireAdmin();
  const [t, stores, mails, aiCfg, assistantCfg] = await Promise.all([
    adminTotals(),
    adminStores(),
    adminMails(),
    getAiSettings(),
    getAiConfig(),
  ]);
  const NAMES: Record<string, string> = { running: "Sürüyor", success: "Başarılı", partial: "Eksik", failed: "Başarısız" };
  const MAIL: Record<string, string> = { pending: "Bekliyor", sent: "Gönderildi", failed: "Gönderilemedi" };
  const cells: [string, number | string][] = [
    ["Üye", t.users],
    ["Doğrulanmış", t.verified],
    ["Bekleyen alarm", t.alerts],
    ["Gerçekleşen alarm", t.hits],
    ["Mağazaya tıklama (7 gün)", t.clicks7],
    ["Pazaryeri tıklama (7 gün)", t.partnerClicks7],
    ["AI işlem (30 gün)", t.aiAuto30],
    ["AI yeni sayfa (30 gün)", t.aiPages30],
  ];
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

      <div className="mag-panel flex flex-wrap items-center justify-between gap-3 border-l-4 border-l-accent2 p-4 text-sm font-medium">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className={`mag-badge ${aiCfg.autoEnabled ? "mag-badge-ok" : "mag-badge-muted"}`}>
            {aiCfg.autoEnabled ? "AI Eşleştirme Otomasyonu Aktif" : "AI Otomasyonu Kapalı"}
          </span>
          {!assistantCfg.configured && (
            <Link href="/yonetim/asistan" className="book-a">
              Öneri Asistanı AI anahtarı bekleniyor → Ayarla
            </Link>
          )}
          {t.pending > 0 ? (
            <Link href="/yonetim/eslesmeler" className="book-a">
              {t.pending} bekleyen ürün var →
            </Link>
          ) : (
            <span className="text-xs font-bold text-drop">Tüm ürünler eşleşmiş durumda</span>
          )}
          {t.nosum > 0 && (
            <Link href="/yonetim/seriler" className="book-a">
              {t.nosum} serinin özeti yok →
            </Link>
          )}
          {!mailReady() && (
            <span className="mag-badge mag-badge-yl">E-posta kapalı (SMTP tanımlı değil)</span>
          )}
        </div>
        <Link href="/yonetim/eslesmeler" className="glass-btn text-xs">
          AI Eşleştirme Merkezi →
        </Link>
      </div>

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
                    <span className="inline-flex items-center gap-2">
                      <StoreLogo slug={s.slug} name={s.name} size="sm" />
                      <span>{s.name}</span>
                      {!s.active && <span className="mag-badge mag-badge-muted">Kapalı</span>}
                    </span>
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
