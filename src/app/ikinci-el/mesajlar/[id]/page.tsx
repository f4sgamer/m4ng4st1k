import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageComposer } from "@/components/market/MessageComposer";
import { PageBand, PageHero } from "@/components/PageBand";
import { requireUser } from "@/lib/auth";
import { getThread } from "@/lib/market-social";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Konuşma", robots: { index: false } };

export default async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const user = await requireUser(`/ikinci-el/mesajlar/${id}`);
  if (!Number.isInteger(id)) notFound();
  const t = await getThread(user.id, id);
  if (!t) notFound();
  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[{ label: "İkinci El Pazarı", href: "/ikinci-el" }, { label: "Mesajlar", href: "/ikinci-el/mesajlar" }, { label: t.otherName }]}
        title={t.otherName}
        subtitle={<>İlan: <Link className="book-a" href={`/ikinci-el/${t.listingSlug}`}>{t.listingTitle}</Link> · {formatPrice(t.listingPrice)}</>}
        actions={
          <div className="flex gap-2">
            <Link href={`/ikinci-el/satici/${t.otherKey}`} className="glass-btn text-xs">{t.role === "alici" ? "Satıcının dükkanı" : "Alıcının profili"}</Link>
            {t.role === "alici" && t.listingStatus === "active" && <Link href={`/ikinci-el/${t.listingSlug}`} className="btn-primary text-xs">Güvenle satın al</Link>}
          </div>
        }
      />
      <PageBand tone="wh" innerClassName="max-w-3xl space-y-4">
        <ol className="space-y-2">
          {!t.messages.length && <li className="text-center text-xs text-muted">İlk mesajı sen yaz. Kondisyon, ek fotoğraf veya teslimat hakkında soru sorabilirsin.</li>}
          {t.messages.map((m) => (
            <li key={m.id} className={m.system ? "text-center" : m.mine ? "flex justify-end" : "flex justify-start"}>
              {m.system ? (
                <p className="inline-block rounded-2xl border border-line bg-[var(--mag-yl-bg)] px-3 py-2 text-xs text-[var(--mag-yl-ink)]">{m.body}</p>
              ) : (
                <div className={`max-w-[80%] rounded-xl border-2 px-3 py-2 text-sm whitespace-pre-line ${m.mine ? "border-[var(--mag-border)] bg-[var(--mag-gn-bg)]" : "border-line bg-bg"}`}>
                  {m.body}
                  <span className="mt-1 block text-right text-[10px] text-muted">
                    {new Date(m.createdAt).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" })}{m.masked ? " · bilgi gizlendi" : ""}
                  </span>
                </div>
              )}
            </li>
          ))}
        </ol>
        <MessageComposer threadId={t.id} />
      </PageBand>
    </>
  );
}
