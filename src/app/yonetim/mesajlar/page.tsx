import { AdminForm } from "@/components/AdminForm";
import { requireAdmin } from "@/lib/auth";
import { CONTACT_TOPICS, isContactTopic, listContactMessages } from "@/lib/contact";
import { deleteContact, toggleContact } from "../islemler";

export const dynamic = "force-dynamic";

export default async function Page() {
  await requireAdmin();
  const list = await listContactMessages();
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">İletişim formundan gelen mesajlar. Bir yıldan eski mesajlar kendiliğinden silinir.</p>
      {!list.length && <p className="mag-panel p-6 text-sm">Henüz mesaj yok.</p>}
      {list.map((m) => (
        <article key={m.id} className={`mag-panel space-y-3 p-5 ${m.handled ? "opacity-65" : ""}`}>
          <header className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-bold">{isContactTopic(m.topic) ? CONTACT_TOPICS[m.topic] : m.topic}{m.handled ? " (yanıtlandı)" : ""}</h2>
            <span className="text-xs text-muted">{m.at}</span>
          </header>
          <p className="text-sm break-all">{m.name} · <a className="underline" href={`mailto:${encodeURIComponent(m.email)}`}>{m.email}</a></p>
          <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{m.body}</p>
          <div className="flex flex-wrap gap-3">
            <AdminForm action={toggleContact} submit={m.handled ? "Yeniden aç" : "Yanıtlandı işaretle"} variant="secondary" values={{ id: m.id }} />
            <AdminForm action={deleteContact} submit="Sil" variant="danger" values={{ id: m.id }} />
          </div>
        </article>
      ))}
    </div>
  );
}
