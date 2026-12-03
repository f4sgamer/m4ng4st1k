import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSeries, seriesOffers, seriesVolumes } from "@/db/queries";
import { SeriesCompleter } from "@/components/SeriesCompleter";
import { currentUser } from "@/lib/auth";
import { mineFor } from "@/lib/mine";
import { volumeShort } from "@/lib/text";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ basla?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await getSeries((await params).slug);
  if (!s) return { title: "Bulunamadı" };
  return {
    title: `${s.title} manga serisi en ucuz fiyatlar`,
    description: `${s.title} serisinin tüm ciltleri, en ucuz fiyatları ve seriyi en ucuza tamamlama hesabı.`,
    alternates: { canonical: `/seri/${s.slug}` },
  };
}

export default async function SeriesPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const s = await getSeries(slug);
  if (!s) notFound();
  const [vols, offers] = await Promise.all([seriesVolumes(s.slug), seriesOffers(s.id)]);
  const user = await currentUser();
  const basla = Number(sp.basla);
  const initialFrom = Number.isInteger(basla) && basla > 1 && basla <= 500 ? basla : null;
  const jpLabel = s.jpVolumes
    ? `Japonya: ${s.jpVolumes} cilt (${s.jpStatus === "completed" ? "tamamlandı" : s.jpStatus === "hiatus" ? "ara verdi" : "sürüyor"})`
    : null;
  return (
    <>
      <h1 className="page-title">{s.title}</h1>
      <p className="mt-2 text-muted">
        {s.author && `${s.author}, `}
        <Link href={`/yayinevi/${s.publisherSlug}`} className="underline underline-offset-4 hover:text-accent">{s.publisher}</Link>
        {" · "}
        {[
          `Türkiye: ${vols.length} cilt`,
          s.status === "completed" && "TR tamamlandı",
          jpLabel,
        ].filter(Boolean).join(" · ")}
      </p>
      {s.genres.length > 0 && <p className="mt-1 text-sm text-muted">{s.genres.join(", ")}</p>}
      {s.description && <p className="mt-4 max-w-2xl">{s.description}</p>}
      <div className="mt-8">
        <SeriesCompleter
          seriesId={s.id} slug={s.slug} mine={user && await mineFor(user.id, s.id)}
          offers={offers} animeNote={s.animeNote} animeResumeVolume={s.animeResumeVolume} initialFrom={initialFrom}
          volumes={vols.map((v) => ({ id: v.id, slug: v.slug, name: volumeShort(v.number, v.label), title: v.seriesTitle, number: v.number, coverUrl: v.coverUrl, borrowed: v.borrowed }))}
        />
      </div>
    </>
  );
}
