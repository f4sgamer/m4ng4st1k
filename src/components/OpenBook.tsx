"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Detail } from "@/lib/detail";
import { shortTitle } from "@/lib/shelf";
import { formatPrice, volumeName, volumeShort } from "@/lib/text";
import type { Mine } from "@/lib/mine";
import { BookActions } from "./BookActions";
import { useMine, type MineApi } from "./useMine";
import { calm } from "./BookStage";
import { Cover } from "./Cover";
import { PriceChart } from "./PriceChart";

export type BookVolume = { id: number; slug: string; number: number; label: string | null; price: number | null; coverUrl: string | null };
export type BookSeries = {
  slug: string; title: string; author: string | null; publisher: string; publisherSlug: string;
  genres: string[]; summary: string; completed: boolean;
  jpStatus?: string | null; jpVolumes?: number | null; animeNote?: string | null; animeResumeVolume?: number | null;
};
type Flip = { to: Detail; dir: 1 | -1; n: number; dur: number; step: number; path: BookVolume[] };

const PER_PAGE = 30;
const ship = (n: number | null) => (n === null ? null : n === 0 ? "Kargo bedava" : `+ ${formatPrice(n)} kargo`);

export function OpenBook({ series, volumes, initial, mine }: { series: BookSeries; volumes: BookVolume[]; initial: Detail; mine: Mine | null }) {
  const api = useMine(mine);
  const [cur, setCur] = useState(initial);
  const [flip, setFlip] = useState<Flip | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [live, setLive] = useState<"checking" | "done" | null>(null);
  const cache = useRef(new Map<string, Promise<Detail | null>>());
  const idx = (slug: string) => volumes.findIndex((v) => v.slug === slug);
  const at = idx(cur.v.slug);

  const load = useCallback((slug: string) => {
    let p = cache.current.get(slug);
    if (!p) {
      p = fetch(`/api/cilt/${slug}`).then((r) => (r.ok ? (r.json() as Promise<Detail>) : null)).catch(() => null);
      cache.current.set(slug, p);
      p.then((d) => { if (!d) cache.current.delete(slug); });
    }
    return p;
  }, []);

  const go = useCallback(async (slug: string) => {
    if (flip || loading || slug === cur.v.slug) return;
    setLoading(slug);
    const to = await load(slug);
    setLoading(null);
    if (!to) { location.href = `/manga/${slug}`; return; }
    history.replaceState(history.state, "", `/manga/${slug}`);
    document.title = `${volumeName(series.title, to.v.number, to.v.label)} en ucuz fiyat | Mangastik`;
    const a = idx(cur.v.slug), b = idx(slug), n = Math.abs(b - a);
    if (calm() || innerWidth < 1024) { setCur(to); return; }
    const dir = b > a ? 1 : -1;
    const path = Array.from({ length: n - 1 }, (_, i) => volumes[a + dir * (i + 1)]);
    setFlip({ to, dir, n, path, dur: n === 1 ? 800 : Math.max(300, 720 - n * 22), step: n === 1 ? 0 : Math.max(45, Math.min(230, 1500 / n)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur, flip, loading, load, series.title]);

  // Son yaprak indiğinde yeni cilt kalıcı olur (animationend kaçsa bile).
  useEffect(() => {
    if (!flip) return;
    const t = setTimeout(() => { setCur(flip.to); setFlip(null); }, flip.step * (flip.n - 1) + flip.dur + 30);
    return () => clearTimeout(t);
  }, [flip]);

  // Anlık fiyat: sayfa açılınca bayat fiyatlar mağazadan tazelenir.
  useEffect(() => {
    let on = true;
    const slug = cur.v.slug;
    const stale = cur.checked === null || Date.now() - cur.checked > 20 * 60_000 || cur.offers.some((o) => Date.now() - Number(o.lastSeen) * 1000 > 20 * 60_000);
    if (!stale) { setLive(null); return; }
    setLive("checking");
    fetch(`/api/cilt/${slug}`, { method: "POST" }).then((r) => r.json()).then((r: { detail: Detail | null }) => {
      if (!on) return;
      setLive("done");
      if (r.detail) { cache.current.set(slug, Promise.resolve(r.detail)); setCur((c) => (c.v.slug === slug ? r.detail! : c)); }
    }).catch(() => on && setLive(null));
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur.v.slug]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches("input, textarea, select") || e.altKey || e.ctrlKey || e.metaKey) return;
      const next = e.key === "ArrowRight" ? volumes[at + 1] : e.key === "ArrowLeft" ? volumes[at - 1] : null;
      if (next) go(next.slug);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [at, go, volumes]);

  const left = (d: Detail) => <LeftPage d={d} owned={api.mine?.owned} series={series} volumes={volumes} go={go} warm={load} loading={loading} target={flip?.to.v.slug} />;
  const right = (d: Detail, still = false) => <RightPage d={d} api={api} live={still ? null : live} />;

  return (
    <div className="book-stage">
      <div className="book" aria-busy={!!flip || !!loading}>
        <div className="page page-l">{left(flip && flip.dir < 0 ? flip.to : cur)}</div>
        <div className="page page-r">{right(flip && flip.dir > 0 ? flip.to : cur)}</div>
        {flip && Array.from({ length: flip.n }, (_, i) => (
          <div key={i} aria-hidden inert className={`leaf ${flip.dir > 0 ? "leaf-fwd" : "leaf-back"}`}
            style={{ "--z0": 100 + flip.n - i, "--z1": 100 + i, animationDuration: `${flip.dur}ms`, animationDelay: `${i * flip.step}ms` } as React.CSSProperties}>
            <div className={`face ${flip.dir > 0 ? "page-r" : "page-l"}`}>{i === 0 ? (flip.dir > 0 ? right(cur, true) : left(cur)) : <Ghost v={flip.path[i - 1]} />}</div>
            <div className={`face face-back ${flip.dir > 0 ? "page-l" : "page-r"}`}>{i === flip.n - 1 ? (flip.dir > 0 ? left(flip.to) : right(flip.to, true)) : <Ghost v={flip.path[i]} />}</div>
          </div>
        ))}
        {at > 0 && <button type="button" className="corner corner-l" onClick={() => go(volumes[at - 1].slug)} aria-label={`Önceki: ${volumeShort(volumes[at - 1].number, volumes[at - 1].label)}`}>‹</button>}
        {at < volumes.length - 1 && <button type="button" className="corner corner-r" onClick={() => go(volumes[at + 1].slug)} aria-label={`Sonraki: ${volumeShort(volumes[at + 1].number, volumes[at + 1].label)}`}>›</button>}
      </div>
    </div>
  );
}

const Ghost = ({ v }: { v?: BookVolume }) => (
  <div className="grid h-full place-items-center"><span className="font-display text-[9rem] leading-none font-bold opacity-15">{v?.label ?? (v?.number || "")}</span></div>
);

function LeftPage({ d, owned, series, volumes, go, warm, loading, target }: {
  d: Detail; owned?: number[]; series: BookSeries; volumes: BookVolume[]; go: (slug: string) => void; warm: (slug: string) => void; loading: string | null; target?: string;
}) {
  const here = volumes.findIndex((v) => v.slug === d.v.slug);
  const pages = Math.ceil(volumes.length / PER_PAGE);
  const [pick, setPick] = useState<{ slug: string; p: number } | null>(null);
  const p = pick?.slug === d.v.slug ? pick.p : Math.floor(here / PER_PAGE);
  const shown = volumes.slice(p * PER_PAGE, (p + 1) * PER_PAGE);
  return (
    <div className="page-in">
      <Link href="/manga" className="back-link">‹ Kitaplığa dön</Link>
      <div className="flex min-h-0 gap-5 lg:gap-6">
        <div className="book-cover"><Cover key={d.v.id} title={d.v.seriesTitle} number={d.v.number} url={d.v.coverUrl} sizes="300px" priority out={d.v.price === null} borrowed={d.v.borrowed} /></div>
        <div className="min-w-0 flex-1">
          <h1 className="book-title">{shortTitle(series.title)}</h1>
          {d.v.number > 0 && <p className="book-vol">{volumeShort(d.v.number, d.v.label)}</p>}
          <dl className="book-meta">
            {series.author && <div><dt>Yazar</dt><dd>{series.author}</dd></div>}
            <div><dt>Yayınevi</dt><dd><Link href={`/yayinevi/${series.publisherSlug}`} className="book-a">{series.publisher}</Link></dd></div>
            {series.genres.length > 0 && <div><dt>Tür</dt><dd>{series.genres.join(", ")}</dd></div>}
            {d.v.releaseDate && <div><dt>Baskı</dt><dd>{new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${d.v.releaseDate}T00:00:00Z`))}</dd></div>}
            {series.jpVolumes && (
              <div>
                <dt>Japonya</dt>
                <dd>{series.jpVolumes} cilt{series.jpStatus === "completed" ? " (tamamlandı)" : series.jpStatus === "hiatus" ? " (ara verdi)" : " (sürüyor)"} · TR: {volumes.length} cilt</dd>
              </div>
            )}
          </dl>
        </div>
      </div>
      <p className="book-sum">{series.summary}{series.completed && " Orijinal seri tamamlandı."}</p>
      {series.animeResumeVolume && (
        <p className="mb-2 border-l-2 border-(--stamp) bg-(--paper-2) px-2.5 py-1.5 text-xs">
          {series.animeNote ? `${series.animeNote} ` : `Anime sonrası ${series.animeResumeVolume}. ciltten devam edebilirsin. `}
          <Link href={`/seri/${series.slug}?basla=${series.animeResumeVolume}`} className="book-a font-semibold">
            {series.animeResumeVolume}. ciltten en ucuza tamamla →
          </Link>
        </p>
      )}
      <div className="mt-auto">
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h2 className="book-h">{volumes.length === 1 ? "Tek cilt" : `${volumes.length} cilt`}</h2>
          <div className="flex items-center gap-3 text-sm">
            {pages > 1 && <>
              <button type="button" disabled={p === 0} onClick={() => setPick({ slug: d.v.slug, p: p - 1 })} className="chip-nav" aria-label="Önceki ciltler">‹</button>
              <span>{p + 1} / {pages}</span>
              <button type="button" disabled={p === pages - 1} onClick={() => setPick({ slug: d.v.slug, p: p + 1 })} className="chip-nav" aria-label="Sonraki ciltler">›</button>
            </>}
            {volumes.length > 1 && <Link href={`/seri/${series.slug}`} className="book-a">Seriyi tamamla</Link>}
          </div>
        </div>
        <ul className="chips">
          {shown.map((v) => (
            <li key={v.id}>
              <button type="button" onClick={() => go(v.slug)} onMouseEnter={() => warm(v.slug)} aria-current={v.slug === d.v.slug ? "true" : undefined}
                title={`${volumeShort(v.number, v.label)}: ${v.price === null ? "stokta yok" : formatPrice(v.price)}`} aria-label={`${volumeShort(v.number, v.label)}, ${v.price === null ? "stokta yok" : formatPrice(v.price)}`}
                className={`chip ${v.price === null ? "chip-out" : ""} ${owned?.includes(v.id) ? "chip-own" : ""} ${v.slug === loading || v.slug === target ? "chip-wait" : ""}`}>{v.label ?? (v.number || "•")}</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function RightPage({ d, api, live }: { d: Detail; api: MineApi; live: "checking" | "done" | null }) {
  const best = d.offers.find((o) => o.inStock);
  const time = useMemo(() => (d.checked ? new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" }).format(d.checked) : null), [d.checked]);
  return (
    <div className="page-in">
      {best ? (
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div>
            <p className="book-small flex flex-wrap items-center gap-2">
              <span>En ucuz, {best.store}</span>
              {d.v.isAllTimeLow && <span className="bg-[#00702f] px-1.5 py-0.5 text-[11px] font-bold text-white">Tüm zamanların en düşüğü</span>}
              {!d.v.isAllTimeLow && d.v.isLow90d && <span className="bg-[#00702f] px-1.5 py-0.5 text-[11px] font-bold text-white">Son 90 günün en düşüğü</span>}
              {d.v.restocked && <span className="bg-[#1463c8] px-1.5 py-0.5 text-[11px] font-bold text-white">Stoka geri döndü</span>}
            </p>
            <p className="book-price">{formatPrice(best.price)}</p>
            <p className="book-small">{best.pct > 0 && <><s>{formatPrice(best.listPrice!)}</s> yerine, <b>%{best.pct} indirimli</b></>}{best.pct > 0 && ship(best.shipping) && ", "}{ship(best.shipping)}</p>
          </div>
          <a href={`/git/${best.id}`} target="_blank" rel="sponsored nofollow noopener" className="book-btn">Ürüne git</a>
        </div>
      ) : (
        <div>
          <p className="book-price" style={{ fontSize: "1.5rem" }}>Şu anda hiçbir mağazada stokta yok</p>
          {d.v.oop && <p className="book-small mt-1 font-semibold">Baskısı tükenmiş olabilir (30+ gündür tüm mağazalarda stoksuz). Aşağıdan stok alarmı kurabilirsin.</p>}
        </div>
      )}
      <BookActions key={d.v.id} volumeId={d.v.id} slug={d.v.slug} best={best?.price ?? null} api={api} />
      <h2 className="book-h mt-3 mb-1">Mağazalar</h2>
      <ul className="stores">
        {d.offers.map((o) => (
          <li key={o.id} className={o.inStock ? "" : "out"}>
            <a href={`/git/${o.id}`} target="_blank" rel="sponsored nofollow noopener" aria-label={`${o.store}: ${formatPrice(o.price)}${o.inStock ? "" : ", stokta yok"}. Mağazaya git`}>
              <span className="s-name">
                {o.store}
                {o.sponsored && <span className="ml-1.5 bg-[#ffdc00] px-1 py-0.5 text-[10px] font-bold text-[#111]">Sponsorlu</span>}
              </span>
              <span className="s-note">{!o.inStock ? "Stokta yok" : ship(o.shipping)}</span>
              {o.inStock && o.pct > 0 ? <span className="s-off">%{o.pct} indirim</span> : <span />}
              <span className="s-list">{o.inStock && o.pct > 0 && <s>{formatPrice(o.listPrice!)}</s>}</span>
              <span className="s-price">{formatPrice(o.price)}</span>
              <span aria-hidden className="s-go">Git ›</span>
            </a>
          </li>
        ))}
        {!d.offers.length && <li className="book-small py-2">Bu cildi satan mağaza bulunamadı.</li>}
      </ul>
      <p className="book-small mt-1.5" aria-live="polite">{live === "checking" ? "Fiyatlar mağazalardan şu an kontrol ediliyor…" : time && `Son kontrol ${time}. Kargo mağazaya göre değişir.`}</p>
      <div className="chart-slot"><PriceChart key={d.v.id} compact points={d.points} stores={d.stores} now={d.now} /></div>
    </div>
  );
}
