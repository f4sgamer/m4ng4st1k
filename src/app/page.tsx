import Link from "next/link";
import { dropPct, newest, shelfSeries, topDrops, type VolumeCard } from "@/db/queries";
import { Cover } from "@/components/Cover";
import { EnterShelf } from "@/components/EnterShelf";
import { SearchForm } from "@/components/SearchForm";
import { shortTitle, spineSize } from "@/lib/shelf";
import { formatPrice, volumeName } from "@/lib/text";

export const dynamic = "force-dynamic";

const NEW_DAYS = 30;
const dateOf = (d: string) => new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

/** Kapağı görünen ciltlerin dizildiği raf */
function DisplayShelf({ items, kind, now }: { items: VolumeCard[]; kind: "new" | "drop"; now: number }) {
  return (
    <ul className="display-shelf">
      {items.map((v, i) => {
        const fresh = kind === "new" && v.releaseDate && now - Date.parse(v.releaseDate) < NEW_DAYS * 86_400_000;
        return (
          <li key={v.id}>
            <Link href={`/manga/${v.slug}`} prefetch={false} className="group block">
              <div className="standing">
                <Cover title={v.seriesTitle} number={v.number} url={v.coverUrl} sizes="(max-width: 640px) 42vw, 180px" eager={i < 6} out={v.price === null} borrowed={v.borrowed} />
                {fresh && <span className="sticker">Yeni</span>}
                {kind === "drop" && <span className="sticker">%{dropPct(v)} düştü</span>}
              </div>
              <div className="board">{v.price === null ? <span className="tag tag-out">Stokta yok</span> : <span className="tag">{formatPrice(v.price)}</span>}</div>
              <p className="mt-3 line-clamp-2 leading-tight font-semibold group-hover:underline">{volumeName(shortTitle(v.seriesTitle), v.number, v.label)}</p>
              {kind === "new" && v.releaseDate && <p className="mt-0.5 text-sm text-muted"><time dateTime={v.releaseDate}>{dateOf(v.releaseDate)}</time></p>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default async function Home() {
  const [drops, fresh, all] = await Promise.all([topDrops(12), newest(18), shelfSeries()]);
  const now = Date.now();
  // Önizleme rafı: cilt sayısı çok olan, herkesin bildiği seriler.
  const pool = [...all].sort((a, b) => b.volumes - a.volumes).slice(0, 130).sort((a, b) => a.title.localeCompare(b.title, "tr"))
    .map((s) => ({ title: s.title, name: shortTitle(s.title), tone: s.tone, volumes: s.volumes }));
  const rows: (typeof pool)[] = [[], [], []];
  let width = 0, r = 0;
  for (const s of pool) {
    const w = spineSize(s).w * 0.86 + 1;
    if (width + w > 1400) { if (++r > 2) break; width = 0; }
    rows[r].push(s); width += w;
  }
  return (
    <div className="home space-y-14">
      <section>
        <h1 className="sr-only">Mangastik, manga fiyatları</h1>
        <div className="mb-5 md:hidden"><SearchForm big /></div>
        <EnterShelf rows={rows} total={all.length} />
      </section>
      <section aria-labelledby="yeni">
        <h2 id="yeni" className="page-title mb-5">Yeni çıkan ciltler</h2>
        <DisplayShelf items={fresh} kind="new" now={now} />
      </section>
      {drops.length > 0 && (
        <section aria-labelledby="dusen">
          <h2 id="dusen" className="page-title mb-5">Bugün fiyatı düşenler</h2>
          <DisplayShelf items={drops} kind="drop" now={now} />
        </section>
      )}
    </div>
  );
}
