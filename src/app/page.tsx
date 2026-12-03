import Link from "next/link";
import { activeSponsored, allTimeLows, dropPct, newest, recentlyRestocked, shelfSeries, topDrops, type VolumeCard } from "@/db/queries";
import { Cover } from "@/components/Cover";
import { EnterShelf } from "@/components/EnterShelf";
import { SearchForm } from "@/components/SearchForm";
import { shortTitle, spineSize } from "@/lib/shelf";
import { formatPrice, volumeName } from "@/lib/text";

export const dynamic = "force-dynamic";

const NEW_DAYS = 30;
const dateOf = (d: string) => new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

/** Kapağı görünen ciltlerin dizildiği raf */
function DisplayShelf({ items, kind, now }: { items: VolumeCard[]; kind: "new" | "drop" | "low" | "restock"; now: number }) {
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
                {kind === "low" && <span className="sticker" style={{ background: "#00702f" }}>Tarihi dip</span>}
                {kind === "restock" && <span className="sticker" style={{ background: "#1463c8" }}>Stoka döndü</span>}
              </div>
              <div className="board">{v.price === null ? <span className="tag tag-out">Stokta yok</span> : <span className="tag">{formatPrice(v.price)}</span>}</div>
              <p className="mt-3 line-clamp-2 leading-tight font-semibold group-hover:underline">{volumeName(shortTitle(v.seriesTitle), v.number, v.label)}</p>
              {kind === "new" && v.releaseDate && <p className="mt-0.5 text-sm text-muted"><time dateTime={v.releaseDate}>{dateOf(v.releaseDate)}</time></p>}
              {(kind === "low" || kind === "restock") && v.store && <p className="mt-0.5 text-sm text-muted">{v.store}</p>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default async function Home() {
  const [drops, fresh, lows, restocks, all, sponsored] = await Promise.all([
    topDrops(12), newest(18), allTimeLows(12), recentlyRestocked(12), shelfSeries(), activeSponsored("home"),
  ]);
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
        <div className="mt-4 flex flex-wrap gap-3 text-sm">
          <Link href="/takvim" className="border border-line bg-card px-3.5 py-2 font-medium hover:border-accent">Çıkış takvimi</Link>
          <Link href="/kesfet" className="border border-line bg-card px-3.5 py-2 font-medium hover:border-accent">Akıllı raflar & keşfet</Link>
          <Link href="/ara?dip=1" className="border border-line bg-card px-3.5 py-2 font-medium hover:border-accent">Tarihi dip fırsatlar</Link>
          <Link href="/tara" className="border border-line bg-card px-3.5 py-2 font-medium hover:border-accent">Barkod (ISBN) tara</Link>
        </div>
      </section>
      {sponsored.length > 0 && (
        <section aria-label="Öne çıkan mağaza" className="border border-line bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-block bg-[#ffdc00] px-2 py-0.5 text-xs font-bold text-[#111]">Sponsorlu</span>
              <h2 className="mt-1 font-display text-xl font-bold">{sponsored[0].store}</h2>
              <p className="text-sm text-muted">
                {sponsored[0].inStockCount} cilt stokta{sponsored[0].minPrice !== null ? ` · ${formatPrice(sponsored[0].minPrice)} ve üzeri` : ""}
              </p>
            </div>
            <a href={sponsored[0].homepage} target="_blank" rel="sponsored nofollow noopener" className="bg-accent px-5 py-2.5 text-sm font-semibold text-on-accent hover:opacity-85">
              Mağazaya git →
            </a>
          </div>
        </section>
      )}
      {lows.length > 0 && (
        <section aria-labelledby="dip">
          <div className="mb-5 flex items-baseline justify-between gap-4">
            <h2 id="dip" className="page-title">Tüm zamanların en düşük fiyatındakiler</h2>
            <Link href="/ara?dip=1" className="text-sm underline underline-offset-4 hover:text-accent">Tümünü gör →</Link>
          </div>
          <DisplayShelf items={lows} kind="low" now={now} />
        </section>
      )}
      {restocks.length > 0 && (
        <section aria-labelledby="stok">
          <div className="mb-5 flex items-baseline justify-between gap-4">
            <h2 id="stok" className="page-title">Stoka geri dönenler</h2>
            <Link href="/ara?yenistok=1" className="text-sm underline underline-offset-4 hover:text-accent">Tümünü gör →</Link>
          </div>
          <DisplayShelf items={restocks} kind="restock" now={now} />
        </section>
      )}
      <section aria-labelledby="yeni">
        <div className="mb-5 flex items-baseline justify-between gap-4">
          <h2 id="yeni" className="page-title">Yeni çıkan ciltler</h2>
          <Link href="/takvim" className="text-sm underline underline-offset-4 hover:text-accent">Çıkış takvimi →</Link>
        </div>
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
