import { AdminForm } from "@/components/AdminForm";
import { AdminTabs, pickTab } from "@/components/AdminTabs";
import { requireAdmin } from "@/lib/auth";
import { CONTACT_TOPICS, isContactTopic, listContactMessages } from "@/lib/contact";
import { deleteContact, toggleContact } from "../islemler";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ sekme?: string }> }) {
  await requireAdmin();
  const tab = pickTab((await searchParams).sekme, ["bekleyen", "yanitlanan"] as const);
  const all = await listContactMessages();
  const list = all.filter((m) => m.handled === (tab === "yanitlanan"));
  return (
    <div className="max-w-4xl space-y-4">
      <AdminTabs base="/yonetim/mesajlar" active={tab} tabs={[{ key: "bekleyen", label: "Yanıt bekleyen", count: all.filter((m) => !m.handled).length }, { key: "yanitlanan", label: "Yanıtlanan" }]} />
      {!list.length && <p className="mag-panel p-4 text-muted">{tab === "bekleyen" ? "Yanıt bekleyen mesaj yok." : "Yanıtlanmış mesaj yok."}</p>}
      {list.map((m) => {
        const topic = isContactTopic(m.topic) ? CONTACT_TOPICS[m.topic] : m.topic;
        return (
          <article key={m.id} className="mag-panel space-y-2 p-4">
            <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="font-semibold">{m.name}</h2>
              <span className="mag-badge mag-badge-info">{topic}</span>
              <span className="break-all text-muted">{m.email}</span>
              <span className="text-muted sm:ml-auto">{m.at}</span>
            </header>
            <p className="max-w-[75ch] leading-relaxed break-words whitespace-pre-wrap">{m.body}</p>
            <div className="yp-bar pt-1">
              <a className="btn-primary" href={`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(`Mangastik: ${topic}`)}`}>E-postayla yanıtla</a>
              <AdminForm action={toggleContact} submit={m.handled ? "Yeniden aç" : "Yanıtlandı işaretle"} variant="secondary" values={{ id: m.id }} />
              <AdminForm action={deleteContact} submit="Sil" variant="danger" confirm={`${m.name} adlı kişinin mesajı kalıcı olarak silinsin mi?`} values={{ id: m.id }} />
            </div>
          </article>
        );
      })}
      <p className="text-xs text-muted">Bir yıldan eski mesajlar kendiliğinden silinir.</p>
    </div>
  );
}
