import Link from "next/link";
import { Cover } from "@/components/Cover";
import { ShareLinks } from "@/components/ShelfShare";
import { MONTHS_TR, yearPersona, type YearSummary } from "@/lib/year-summary";
import { formatPrice } from "@/lib/text";

/** Yıllık özetin gövdesi. Hem /kitapligim/ozet (sahibi) hem /raf/[handle]/ozet/[yil] (herkese açık) kullanır. */
export function YearSummaryView({
  s,
  handle,
  owner,
  shareUrl,
  storyHref,
  years,
  yearHref,
}: {
  s: YearSummary;
  handle: string | null;
  owner: boolean;
  shareUrl: string | null;
  storyHref: string;
  years: number[];
  yearHref: (y: number) => string;
}) {
  const persona = yearPersona(s);
  const max = Math.max(1, ...s.monthly);
  const spent = s.paid + s.estimated;
  const who = owner ? "Sen" : `@${handle}`;

  return (
    <div className="space-y-8">
      {years.length > 1 && (
        <nav aria-label="Yıl seç" className="flex flex-wrap gap-1.5">
          {years.map((y) => (
            <Link key={y} href={yearHref(y)} aria-current={y === s.year ? "page" : undefined} className={`glass-btn text-xs ${y === s.year ? "glass-btn-active" : ""}`}>
              {y}
            </Link>
          ))}
        </nav>
      )}

      <section className="prog-card text-center">
        <p className="text-[11px] font-extrabold tracking-wide uppercase opacity-70">{s.year} manga yılı</p>
        <h2 className="font-display text-4xl leading-tight text-price sm:text-5xl">{persona.title}</h2>
        <p className="mx-auto mt-1 max-w-xl text-sm font-semibold">{persona.line}</p>
        <dl className="mx-auto mt-5 grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
          <Big label="cilt eklendi" value={s.added} accent />
          <Big label="seri" value={s.series} />
          <Big label="yeni seriye başladı" value={s.newSeries} />
          <Big label="okundu" value={s.readOfAdded} />
        </dl>
        {spent > 0 && (
          <p className="mt-3 text-xs font-semibold text-muted">
            Bu yılın rafa eklenenleri: {formatPrice(spent)}
            {s.estimated > 0 && s.paid > 0 ? ` (${formatPrice(s.paid)} girilen ödeme + ${formatPrice(s.estimated)} bugünkü fiyatla tahmin)` : s.paid ? " (girdiğin ödemeler)" : " (bugünkü en ucuz fiyatlarla tahmin)"}
          </p>
        )}
      </section>

      {s.added > 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="mag-panel space-y-3 p-5" aria-labelledby="ozet-ay">
            <h2 id="ozet-ay" className="font-display text-lg">Ay ay rafına eklenenler</h2>
            <div className="flex h-40 items-end gap-1.5" role="img" aria-label={s.monthly.map((n, i) => `${MONTHS_TR[i]} ${n}`).join(", ")}>
              {s.monthly.map((n, i) => (
                <div key={i} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[10px] font-extrabold">{n || ""}</span>
                  <div
                    className="w-full border-2 border-[var(--mag-border)]"
                    style={{ height: `${Math.max(3, (n / max) * 120)}px`, background: i + 1 === s.busiestMonth?.month ? "var(--c-price, #e1002d)" : "var(--mag-ink, #15152b)" }}
                  />
                  <span className="text-[10px] font-bold text-muted">{MONTHS_TR[i].slice(0, 3)}</span>
                </div>
              ))}
            </div>
            {s.busiestMonth && (
              <p className="text-sm">
                En yoğun ay <b>{MONTHS_TR[s.busiestMonth.month - 1]}</b>: {s.busiestMonth.n} cilt.
              </p>
            )}
          </section>

          <section className="mag-panel space-y-2 p-5 text-sm" aria-labelledby="ozet-gercek">
            <h2 id="ozet-gercek" className="font-display text-lg">Yılın gerçekleri</h2>
            <ul className="space-y-1.5">
              {s.topPublisher && <li>🏷️ Favori yayınevi: <b>{s.topPublisher.name}</b> ({s.topPublisher.n} cilt)</li>}
              {s.topGenre && <li>🧭 En çok okunan tür: <b>{s.topGenre.name}</b></li>}
              <li>📚 {s.publishers} farklı yayınevinden cilt</li>
              {s.completedSeries.length > 0 && <li>👑 Tamamlanan seri: <b>{s.completedSeries.join(", ")}</b></li>}
              {s.rarest && (
                <li>
                  💎 En nadir cildin:{" "}
                  <Link href={`/manga/${s.rarest.slug}`} className="book-a">{s.rarest.name}</Link>{" "}
                  ({s.rarest.owners <= 1 ? "Mangastik'te yalnızca sende" : `yalnızca ${s.rarest.owners} kişide`})
                </li>
              )}
              {s.percentile >= 50 && <li>🔥 Bu yıl Mangastik okurlarının <b>%{s.percentile}</b>&apos;inden fazla cilt ekledi{owner ? "n" : ""}.</li>}
              {(s.reviews > 0 || s.posts > 0) && (
                <li>
                  💬 Topluluğa {s.reviews > 0 && <><b>{s.reviews}</b> baskı değerlendirmesi</>}{s.reviews > 0 && s.posts > 0 && " ve "}{s.posts > 0 && <><b>{s.posts}</b> yorum</>} ile katkı
                  {s.helpful > 0 && <> — {s.helpful} kez faydalı bulundu</>}
                </li>
              )}
            </ul>
          </section>
        </div>
      )}

      {s.topSeries.length > 0 && (
        <section aria-labelledby="ozet-seri" className="space-y-3">
          <h2 id="ozet-seri" className="mag-section-h2">{who === "Sen" ? "Yılın serilerin" : `${who} yılın serileri`}</h2>
          <ol className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-5">
            {s.topSeries.map((t, i) => (
              <li key={t.slug}>
                <Link href={`/seri/${t.slug}`} className="mag-it group h-full">
                  <div className="mag-cv relative">
                    <Cover title={t.title} url={t.coverUrl} fillContainer small sizes="(max-width: 640px) 46vw, 180px" />
                    <span className="absolute top-1 left-1 bg-[var(--mag-cover-bg,#e1002d)] px-2 py-0.5 text-xs font-extrabold text-white">#{i + 1}</span>
                  </div>
                  <h3 className="line-clamp-2">{t.title}</h3>
                  <span className="mag-sm">{t.n} cilt</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      {(s.first || s.last) && s.added > 1 && (
        <section className="grid gap-4 sm:grid-cols-2" aria-label="Yılın ilk ve son cildi">
          {s.first && <Edge label="Yılın ilk cildi" e={s.first} />}
          {s.last && <Edge label="Yılın son cildi (şimdilik)" e={s.last} />}
        </section>
      )}

      <section className="share-panel text-center">
        <p className="text-[11px] font-extrabold tracking-wide uppercase opacity-75">Paylaş</p>
        <h2 className="font-display text-2xl leading-tight">{owner ? "Yılını hikâyende paylaş" : `Senin ${s.year} yılın nasıldı?`}</h2>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <a href={storyHref} download={`mangastik-${s.year}.png`} className="btn-primary text-sm">
            📲 Hikâye görselini indir (1080×1920)
          </a>
          {shareUrl && <ShareLinks url={shareUrl} text={`${s.year} manga yılım: ${persona.title} — ${s.added} cilt, ${s.series} seri 📚`} compact />}
          {!owner && (
            <Link href="/kitapligim/ozet" className="glass-btn text-sm">
              Kendi özetimi gör →
            </Link>
          )}
        </div>
        {owner && !shareUrl && (
          <p className="mx-auto mt-2 max-w-lg text-xs font-semibold">
            Bağlantıyla paylaşmak için <Link href="/hesap" className="underline">Profil Ayarları</Link>&apos;ndan rafını herkese açık yap. Hikâye görseli her durumda indirilebilir.
          </p>
        )}
      </section>
    </div>
  );
}

function Big({ label, value, accent = false }: { label: string; value: number; accent?: boolean }) {
  return (
    <div className="border-[3px] border-[var(--mag-border)] bg-[var(--mag-wh-bg,#fff)] p-3">
      <dd className={`font-display text-4xl ${accent ? "text-price" : "text-ink"}`}>{value.toLocaleString("tr-TR")}</dd>
      <dt className="text-xs font-bold text-muted">{label}</dt>
    </div>
  );
}

function Edge({ label, e }: { label: string; e: { name: string; slug: string; coverUrl: string | null; at: string } }) {
  const day = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", timeZone: "Europe/Istanbul" }).format(new Date(e.at));
  return (
    <Link href={`/manga/${e.slug}`} className="glass-card flex items-center gap-3 p-3">
      <div className="mag-cv w-14 shrink-0 !border-2">
        <Cover title={e.name} url={e.coverUrl} fillContainer small sizes="56px" />
      </div>
      <div className="min-w-0">
        <p className="text-[11px] font-extrabold tracking-wide uppercase text-muted">{label}</p>
        <p className="font-display text-base leading-snug">{e.name}</p>
        <p className="text-xs text-muted">{day}</p>
      </div>
    </Link>
  );
}
