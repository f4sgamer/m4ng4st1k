"use client";
import { useEffect, useRef, useState } from "react";
import { BadgeIcon } from "@/components/BadgeIcon";
import { badgeStates, collectorLevel, goalPace, nextBadge, type BadgeState, type ShelfInsights } from "@/lib/shelf-badges";
import { Confetti } from "./ShelfArt";

/** Sayfanın herhangi bir yerinden kitaplıktaki "Kitap ekle" kutusunu açar. */
export const SHELF_ADD_EVENT = "mangastik:raf-ekle";

const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

/** Sayıları sıfırdan hedefe doğru sayarak gösterir (hareket azaltma tercihinde direkt yazar). */
export function CountUp({ value, format = (n: number) => n.toLocaleString("tr-TR"), ms = 900 }: { value: number; format?: (n: number) => string; ms?: number }) {
  const [n, setN] = useState(value);
  const first = useRef(true);
  useEffect(() => {
    if (!first.current || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setN(value);
      return;
    }
    first.current = false;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    setN(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <>{format(n)}</>;
}

async function shareText(text: string, url: string): Promise<"shared" | "copied" | "fail"> {
  try {
    if (navigator.share) {
      await navigator.share({ text, url });
      return "shared";
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    return "copied";
  } catch {
    return "fail";
  }
}

/**
 * Koleksiyoncu kartı: seviye ve deneyim çubuğu, yıllık hedef halkası, bir sonraki rozet teşviki,
 * aylık raf büyümesi grafiği ve rozet vitrini. Yeni açılan rozet konfetiyle kutlanır ve paylaşmaya davet eder.
 */
export function ShelfProgress({
  insights,
  goal,
  shareUrl,
  canAdd = false,
}: {
  insights: ShelfInsights;
  goal: number;
  shareUrl: string;
  /** Kitaplıktaki hızlı ekleme kutusunu açan düğmeyi göster */
  canAdd?: boolean;
}) {
  const level = collectorLevel(insights);
  const badges = badgeStates(insights);
  const next = nextBadge(badges);
  const unlocked = badges.filter((b) => b.unlocked);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const year = new Date().getFullYear();
  const pace = goal ? goalPace(goal, insights.addedThisYear) : null;
  const maxMonth = Math.max(1, ...insights.monthly.map((m) => m.n));

  const share = async (b: BadgeState) => {
    const r = await shareText(`Mangastik kitaplığımda "${b.name}" rozetini kazandım: ${b.desc}.`, shareUrl);
    setShareMsg(r === "copied" ? "Bağlantı kopyalandı!" : r === "shared" ? "Paylaşıldı!" : null);
    setTimeout(() => setShareMsg(null), 2200);
  };

  const R = 46;
  const C = 2 * Math.PI * R;
  const goalPct = goal ? Math.min(1, insights.addedThisYear / goal) : 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr_1fr]">
        {/* Seviye */}
        <div className="prog-card">
          <div className="flex items-center gap-3">
            <span className="lvl-badge" aria-hidden>
              {level.level}
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold opacity-70">Koleksiyoncu seviyesi</p>
              <p className="font-display text-xl leading-tight">{level.title}</p>
            </div>
          </div>
          <div className="xp-bar mt-3" aria-label={`Deneyim ${level.xp}`}>
            <i style={{ "--w": `${level.pct}%` } as React.CSSProperties} />
          </div>
          <p className="mt-1.5 text-xs font-semibold">
            <CountUp value={level.xp} /> XP
            {level.next !== null ? (
              <>
                {" "}· <b>{level.nextTitle}</b> için {level.next - level.xp} XP
              </>
            ) : (
              " · En üst seviyedesin!"
            )}
          </p>
          <p className="mt-1 text-[11px] opacity-70">Cilt +10 · Yeni seri +15 · Tam seri +60 · Not +20 · Takipçi +25</p>
        </div>

        {/* Yıllık hedef */}
        <div className="prog-card flex items-center gap-4">
          <svg viewBox="0 0 110 110" className="goal-ring size-28 shrink-0" aria-hidden>
            <circle cx="55" cy="55" r={R} className="goal-track" />
            <circle
              cx="55"
              cy="55"
              r={R}
              className="goal-fill"
              strokeDasharray={C}
              style={{ "--off": `${C * (1 - goalPct)}`, "--full": `${C}` } as React.CSSProperties}
            />
            <text x="55" y="52" textAnchor="middle" className="goal-num">
              {insights.addedThisYear}
            </text>
            <text x="55" y="70" textAnchor="middle" className="goal-sub">
              {goal ? `/ ${goal}` : "cilt"}
            </text>
          </svg>
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold opacity-70">{year} hedefi</p>
            {goal ? (
              <>
                <p className="font-display text-lg leading-tight">
                  {goalPct >= 1 ? "Hedef tamam! " : `%${Math.round(goalPct * 100)} tamamlandı`}
                </p>
                <p className="mt-1 text-xs font-semibold">
                  {goalPct >= 1
                    ? "Çıtayı yükseltmeye ne dersin?"
                    : pace && pace.ahead >= 0
                      ? `Programın ${pace.ahead} cilt önündesin `
                      : `Programa yetişmek için ${-(pace?.ahead ?? 0)} cilt ekle`}
                </p>
              </>
            ) : (
              <>
                <p className="font-display text-lg leading-tight">Bu yıl {insights.addedThisYear} cilt</p>
                <p className="mt-1 text-xs font-semibold">Rafım bölümündeki Özelleştir’den bir hedef koy, ilerlemeni burada izle.</p>
              </>
            )}
            <p className="mt-1 text-[11px] opacity-70">Bu ay: {insights.addedThisMonth} cilt</p>
          </div>
        </div>

        {/* Bir sonraki rozet */}
        <div className="prog-card">
          {next ? (
            <>
              <p className="text-[11px] font-extrabold opacity-70">Sıradaki rozet</p>
              <div className="mt-1 flex items-center gap-3">
                <span className="badge-ico badge-locked text-3xl" style={{ "--b": next.tone } as React.CSSProperties} aria-hidden>
                  <BadgeIcon id={next.id} />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-lg leading-tight">{next.name}</p>
                  <p className="text-xs font-semibold">{next.nudge(next.left)}</p>
                </div>
              </div>
              <div className="xp-bar mt-3">
                <i style={{ "--w": `${next.pct}%`, background: next.tone } as React.CSSProperties} />
              </div>
              <p className="mt-1 text-[11px] font-bold opacity-70">
                {next.value} / {next.target}
              </p>
              {canAdd && (
                <button type="button" onClick={() => dispatchEvent(new Event(SHELF_ADD_EVENT))} className="btn-primary mt-2 !min-h-8 text-xs">
                  Rafına kitap ekle
                </button>
              )}
            </>
          ) : (
            <p className="font-display text-lg">Bütün rozetler senin!</p>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.6fr]">
        {/* Raf büyümesi */}
        <div className="prog-card">
          <p className="text-[11px] font-extrabold opacity-70">Raf büyümesi · son 12 ay</p>
          <div className="grow-chart mt-3" role="img" aria-label="Aylara göre rafa eklenen cilt sayısı">
            {insights.monthly.map((m, i) => (
              <div key={m.month} className="grow-col" title={`${MONTHS[Number(m.month.slice(5)) - 1]} ${m.month.slice(0, 4)}: ${m.n} cilt`}>
                <span className="grow-n">{m.n || ""}</span>
                <i style={{ "--h": `${Math.max(m.n ? 6 : 2, (m.n / maxMonth) * 100)}%`, "--i": i } as React.CSSProperties} />
                <small>{MONTHS[Number(m.month.slice(5)) - 1].slice(0, 1)}</small>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 text-xs font-semibold">
            <span>
              Okuma oranı: <b>%{insights.owned ? Math.round((insights.read / insights.owned) * 100) : 0}</b>
            </span>
            <span>
              Okunmayı bekleyen: <b>{insights.owned - insights.read}</b> cilt
            </span>
          </div>
        </div>

        {/* Rozetler */}
        <div className="prog-card">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[11px] font-extrabold opacity-70">
              Rozetler · {unlocked.length}/{badges.length}
            </p>
            {shareMsg && <span className="text-xs font-extrabold text-accent2" role="status">{shareMsg}</span>}
            <button type="button" onClick={() => setShowAll((v) => !v)} className="text-xs font-extrabold underline">
              {showAll ? "Daha az" : "Tümünü gör"}
            </button>
          </div>
          <ul className="badge-grid mt-3">
            {(showAll ? badges : [...unlocked.slice(-6), ...badges.filter((b) => !b.unlocked).slice(0, Math.max(2, 8 - Math.min(6, unlocked.length)))]).map((b, i) => (
              <li key={b.id} className={`badge ${b.unlocked ? "badge-on" : ""}`} style={{ "--b": b.tone, "--i": i } as React.CSSProperties}>
                <span className={`badge-ico ${b.unlocked ? "" : "badge-locked"}`} aria-hidden>
                  <BadgeIcon id={b.id} />
                </span>
                <b>{b.name}</b>
                <small>{b.unlocked ? b.desc : `${b.value}/${b.target}`}</small>
                {!b.unlocked && (
                  <span className="badge-prog" aria-hidden>
                    <i style={{ width: `${b.pct}%` }} />
                  </span>
                )}
                {b.unlocked && (
                  <button type="button" onClick={() => share(b)} className="badge-share" aria-label={`${b.name} rozetini paylaş`}>
                    Paylaş
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/**
 * Yeni açılan rozeti konfetiyle kutlar. Kitaplıkta hangi bölüm açık olursa olsun görünsün diye
 * ilerleme kartlarından ayrı, sayfanın kökünde durur.
 */
export function BadgeCelebration({ insights, shareUrl }: { insights: ShelfInsights; shareUrl: string }) {
  const unlocked = badgeStates(insights).filter((b) => b.unlocked);
  const [fresh, setFresh] = useState<BadgeState[]>([]);
  const [shareMsg, setShareMsg] = useState<string | null>(null);

  // Daha önce görülmemiş rozetler kutlanır (tarayıcıda hatırlanır).
  useEffect(() => {
    const key = "mangastik-rozetler";
    const seen = new Set<string>(JSON.parse(localStorage.getItem(key) ?? "null") ?? []);
    const first = !localStorage.getItem(key);
    const ids = unlocked.map((b) => b.id);
    localStorage.setItem(key, JSON.stringify(ids));
    if (first) return; // İlk ziyarette eski rozetleri "yeni" diye patlatma.
    const nw = unlocked.filter((b) => !seen.has(b.id));
    if (nw.length) setFresh(nw);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlocked.map((b) => b.id).join()]);

  // Kutlama kartı kendiliğinden kapanır.
  useEffect(() => {
    if (!fresh.length) return;
    const t = setTimeout(() => setFresh([]), 9000);
    return () => clearTimeout(t);
  }, [fresh]);

  const share = async (b: BadgeState) => {
    const r = await shareText(`Mangastik kitaplığımda "${b.name}" rozetini kazandım: ${b.desc}.`, shareUrl);
    setShareMsg(r === "copied" ? "Bağlantı kopyalandı!" : r === "shared" ? "Paylaşıldı!" : null);
    setTimeout(() => setShareMsg(null), 2200);
  };

  if (!fresh.length) return null;
  // Toplu eklemede art arda kart çıkmasın: birden çok rozet tek kartta kutlanır.
  const many = fresh.length > 1;
  return (
    <div className="badge-toast" role="status">
      <Confetti pieces={24} />
      <span className="badge-ico text-4xl" aria-hidden><BadgeIcon id={fresh[0].id} /></span>
      <div className="min-w-0 flex-1">
        <p className="font-display text-lg leading-tight">{many ? `${fresh.length} yeni rozet kazandın` : `${fresh[0].name} rozetini kazandın`}</p>
        <p className="mt-0.5 text-xs font-semibold opacity-80">
          {many ? fresh.slice(0, 3).map((b) => b.name).join(", ") + (fresh.length > 3 ? ` ve ${fresh.length - 3} rozet daha` : "") : fresh[0].desc}
        </p>
        <div className="mt-2.5 flex gap-1.5">
          {!many && (
            <button type="button" onClick={() => share(fresh[0])} className="glass-btn !min-h-9 text-xs">{shareMsg ?? "Paylaş"}</button>
          )}
          <button type="button" onClick={() => setFresh([])} className="glass-btn !min-h-9 text-xs">Kapat</button>
        </div>
      </div>
    </div>
  );
}
