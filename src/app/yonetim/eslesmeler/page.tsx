import Link from "next/link";
import { adminMatches, PER } from "@/db/admin";
import { AdminForm } from "@/components/AdminForm";
import { formatPrice, volumeName } from "@/lib/text";
import { approve, approveBySlug, reject } from "../islemler";
import { requireAdmin } from "@/lib/auth";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const p = await searchParams;
  const page = Math.max(1, Math.min(9999, Number(p.sayfa) || 1));
  const alone = p.adaysiz === "1";
  const list = await adminMatches(!alone, page);
  const total = list[0]?.total ?? 0;
  const url = (n: number) => `/yonetim/eslesmeler?sayfa=${n}${alone ? "&adaysiz=1" : ""}`;
  return (
    <>
      <nav className="mb-5 flex gap-6 text-sm"><Link href="/yonetim/eslesmeler" className={alone ? "underline" : "font-semibold"}>Adayı olanlar</Link><Link href="/yonetim/eslesmeler?adaysiz=1" className={alone ? "font-semibold" : "underline"}>Adayı olmayanlar</Link></nav>
      <p className="mb-4 text-sm text-muted">{total} ürün</p>
      <ul>{list.map((l) => (
        <li key={l.id} className="border-b border-line py-4">
          <p><a href={/^https:/.test(l.url) ? l.url : "#"} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold underline underline-offset-4">{l.title}</a> <span className="text-sm text-muted">{l.store}, {l.publisher}, {formatPrice(l.price)}</span></p>
          {l.candidates.map((c) => (
            <div key={c.volumeId} className="mt-2 flex flex-wrap items-baseline gap-x-4 pl-4 text-sm">
              <Link href={`/manga/${c.slug}`} target="_blank" className="underline">{volumeName(c.title, c.number, c.label)}</Link>
              <span className="text-muted">{c.publisher}, %{Math.round(c.score * 100)} benzer{c.price !== null && `, sitede ${formatPrice(c.price)}`}{c.reasons?.length ? `, ${c.reasons.join(", ")}` : ""}</span>
              <AdminForm action={approve} submit="Bu cilt" plain values={{ ilan: l.id, cilt: c.volumeId }} />
            </div>
          ))}
          <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-2 pl-4">
            <AdminForm action={approveBySlug} submit="Eşleştir" plain values={{ ilan: l.id }}><input name="adres" aria-label="Cilt adresi" placeholder="Başka cilt: sayfa adresini yapıştır" className="adm-in w-72" /></AdminForm>
            <AdminForm action={reject} submit="Manga değil / reddet" plain values={{ ilan: l.id }} />
          </div>
        </li>
      ))}</ul>
      <p className="mt-6 flex gap-6 text-sm">{page > 1 && <Link href={url(page - 1)} className="underline">Önceki</Link>}{page * PER < total && <Link href={url(page + 1)} className="underline">Sonraki</Link>}</p>
    </>
  );
}
