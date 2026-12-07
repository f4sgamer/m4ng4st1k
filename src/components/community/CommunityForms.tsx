"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  addComment, deleteReview, openThread, readAllNotifications, reportContent, saveReview, startClub, toggleHelpful, type ActionState,
} from "@/app/topluluk/actions";
import { Avatar } from "./Avatar";
import { AXES, LIMITS, REPORT_REASONS, REVIEW_PROMPTS, type Ratings } from "@/lib/community-shared";

const Msg = ({ s }: { s: ActionState }) =>
  s.error ? (
    <p role="alert" className="border-l-4 border-[var(--mag-cover-bg)] bg-[var(--mag-pk-bg)] px-3 py-2 text-sm font-bold text-[var(--mag-pk-ink)]">{s.error}</p>
  ) : s.ok ? (
    <p role="status" className="border-l-4 border-[var(--c-drop)] bg-[var(--mag-gn-bg)] px-3 py-2 text-sm font-bold text-[var(--mag-gn-ink)]">{s.ok}</p>
  ) : null;

/** Yazamayan kullanıcıya nedenini ve çözümünü gösteren kutu. */
export function CannotPost({ problem, back }: { problem: string; back: string }) {
  const login = problem.startsWith("Yazmak için giriş");
  const handle = problem.includes("kullanıcı adı");
  return (
    <div className="mag-panel flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
      <span className="font-semibold">{problem}</span>
      {login ? (
        <Link href={`/giris?don=${encodeURIComponent(back)}`} className="btn-primary text-xs">Giriş yap</Link>
      ) : handle ? (
        <Link href="/hesap" className="btn-primary text-xs">Kullanıcı adı seç →</Link>
      ) : (
        <Link href="/hesap" className="glass-btn text-xs">Profil Ayarları →</Link>
      )}
    </div>
  );
}

/* ---------- Yıldızlı eksen girişi ---------- */

function StarInput({ name, label, hint, initial }: { name: string; label: string; hint: string; initial: number | null }) {
  const [v, setV] = useState<number | null>(initial);
  return (
    <fieldset className="flex flex-wrap items-center justify-between gap-2">
      <legend className="sr-only">{label}</legend>
      <span className="min-w-0">
        <span className="block text-sm font-extrabold">{label}</span>
        <span className="block text-[11px] text-muted">{hint}</span>
      </span>
      <span className="flex items-center gap-0.5">
        <input type="hidden" name={name} value={v ?? ""} />
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`${label}: ${n} / 5`}
            aria-pressed={v === n}
            onClick={() => setV(v === n ? null : n)}
            className={`size-8 text-xl leading-none transition-transform hover:scale-110 ${v !== null && n <= v ? "text-[#f5a400]" : "text-muted opacity-40"}`}
          >
            ★
          </button>
        ))}
      </span>
    </fieldset>
  );
}

/** Cilt baskı değerlendirmesi: 4 eksende tek tıkla puan + isteğe bağlı kısa yorum. */
export function ReviewForm({
  volumeId, volumeNumber, initial,
}: {
  volumeId: number; volumeNumber: number;
  initial: (Ratings & { body: string | null; spoilerUpTo: number | null }) | null;
}) {
  const [state, action, pending] = useActionState(saveReview, {});
  const [open, setOpen] = useState(Boolean(initial));
  const [deleted, setDeleted] = useState(false);
  // Silindikten sonra yıldızlar ve metin kutusu boş hâliyle yeniden kurulsun.
  const [reset, setReset] = useState(0);
  const current = deleted ? null : initial;
  const [deleting, startDelete] = useTransition();
  const [len, setLen] = useState(initial?.body?.length ?? 0);
  const router = useRouter();
  const prompt = useMemo(() => REVIEW_PROMPTS[volumeId % REVIEW_PROMPTS.length], [volumeId]);
  useEffect(() => {
    if (state.ok) {
      setDeleted(false);
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={action} className="mag-panel space-y-3 p-4 sm:p-5">
      <input type="hidden" name="volumeId" value={volumeId} />
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-lg">{current ? "Değerlendirmeni düzenle" : "Bu cildi değerlendir"}</h3>
        <span className="text-[11px] font-semibold text-muted">Tek tıkla puan ver; yorum isteğe bağlı</span>
      </div>
      <div key={reset} className="grid gap-2 sm:grid-cols-2 sm:gap-x-6">
        {AXES.map((a) => (
          <StarInput key={a.key} name={a.key} label={a.label} hint={a.hint} initial={current?.[a.key] ?? null} />
        ))}
      </div>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="book-a text-sm">
          + Birkaç cümle de yaz: <i>{prompt}</i>
        </button>
      ) : (
        <div className="space-y-2">
          <textarea
            key={reset}
            name="body"
            rows={4}
            maxLength={LIMITS.review}
            defaultValue={current?.body ?? ""}
            placeholder={prompt}
            onChange={(e) => setLen(e.target.value.length)}
            className="mag-input w-full"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="flex cursor-pointer items-center gap-2 font-bold">
              <input type="checkbox" name="spoiler" value="1" key={reset} defaultChecked={current?.spoilerUpTo != null} className="size-4 accent-(--c-accent)" />
              Hikâyeden bahsediyorum (bu cildi okumayanlara gizle{volumeNumber ? ` — ${volumeNumber}. cilde kadar spoiler` : ""})
            </label>
            <span className="text-muted">{len}/{LIMITS.review}</span>
          </div>
        </div>
      )}
      <Msg s={state} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={pending} className="btn-primary text-sm disabled:opacity-50">
          {pending ? "Kaydediliyor…" : current || (state.ok && !deleted) ? "Güncelle" : "Yayınla"}
        </button>
        {(current || (state.ok && !deleted)) && (
          <button
            type="button"
            disabled={deleting}
            onClick={() => startDelete(async () => {
              await deleteReview(volumeId);
              setDeleted(true);
              setOpen(false);
              setLen(0);
              setReset((n) => n + 1);
              router.refresh();
            })}
            className="glass-btn glass-btn-danger text-xs"
          >
            Sil
          </button>
        )}
        <Link href="/topluluk/kurallar" className="ml-auto text-[11px] font-semibold text-muted underline">Topluluk kuralları</Link>
      </div>
    </form>
  );
}

/* ---------- Faydalı oyu ---------- */

export function HelpfulButton({ reviewId, count, voted, disabled, loggedIn }: { reviewId: number; count: number; voted: boolean; disabled?: boolean; loggedIn: boolean }) {
  const [s, setS] = useState({ count, voted });
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!loggedIn || disabled) {
    return <span className="text-xs font-bold text-muted">👍 {s.count} kişi faydalı buldu</span>;
  }
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        aria-pressed={s.voted}
        onClick={() => start(async () => {
          const r = await toggleHelpful(reviewId, !s.voted);
          if ("error" in r) setErr(r.error);
          else setS(r);
        })}
        className={`glass-btn text-xs ${s.voted ? "glass-btn-active" : ""}`}
      >
        👍 Faydalı ({s.count})
      </button>
      {err && <span className="text-xs text-muted">{err}</span>}
    </span>
  );
}

/* ---------- Şikâyet ---------- */

export function ReportButton({ kind, targetId, loggedIn }: { kind: "review" | "post" | "thread"; targetId: number; loggedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(reportContent, {});
  if (!loggedIn) return null;
  if (state.ok) return <span className="text-[11px] font-bold text-muted">✓ Bildirildi</span>;
  return (
    <span className="relative inline-block">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="text-[11px] font-bold text-muted underline-offset-2 hover:underline">
        Şikâyet et
      </button>
      {open && (
        <form action={action} className="mag-panel-hard absolute right-0 z-30 mt-1 w-72 space-y-2 p-3 text-left text-ink">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="targetId" value={targetId} />
          <p className="text-xs font-extrabold">Neden bildiriyorsun?</p>
          <select name="reason" required className="mag-select w-full text-sm" defaultValue="">
            <option value="" disabled>Seç…</option>
            {REPORT_REASONS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
          <textarea name="details" rows={2} maxLength={LIMITS.reportDetails} placeholder="İsteğe bağlı açıklama" className="mag-input w-full text-sm" />
          <Msg s={state} />
          <div className="flex gap-2">
            <button type="submit" disabled={pending} className="btn-primary text-xs">Gönder</button>
            <button type="button" onClick={() => setOpen(false)} className="glass-btn text-xs">Vazgeç</button>
          </div>
        </form>
      )}
    </span>
  );
}

/* ---------- Spoiler seçimi ---------- */

function SpoilerSelect({ maxVolume, small = false }: { maxVolume: number | null; small?: boolean }) {
  return (
    <label className="flex items-center gap-2 text-xs font-bold">
      {small ? "⚠ Spoiler" : "Spoiler:"}
      <select name="spoiler" className={small ? "rounded-full border-2 border-current/40 bg-transparent px-2 py-1 text-xs font-bold" : "mag-select text-xs"} defaultValue="">
        <option value="">Yok</option>
        <option value="genel">Var (herkese gizle)</option>
        {maxVolume !== null && maxVolume > 0 &&
          Array.from({ length: Math.min(maxVolume, 150) }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>{n}. cilde kadar</option>
          ))}
      </select>
    </label>
  );
}

/* ---------- Yorum formu ---------- */

export function CommentForm({
  target, targetId, maxVolume = null, placeholder = "Yorumunu yaz…", compact = false, handle = null,
}: {
  target: "thread" | "news" | "review"; targetId: number; maxVolume?: number | null; placeholder?: string; compact?: boolean; handle?: string | null;
}) {
  const [state, action, pending] = useActionState(addComment, {});
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (state.ok) {
      ref.current?.reset();
      router.refresh();
    }
  }, [state, router]);
  if (compact) {
    return (
      <form ref={ref} action={action} className="space-y-2">
        <input type="hidden" name="target" value={target} />
        <input type="hidden" name="targetId" value={targetId} />
        <textarea name="body" required rows={2} maxLength={LIMITS.post} placeholder={placeholder} className="mag-input w-full" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SpoilerSelect maxVolume={target === "news" ? null : maxVolume} />
          <button type="submit" disabled={pending} className="btn-primary text-xs disabled:opacity-50">{pending ? "Gönderiliyor…" : "Gönder"}</button>
        </div>
        <Msg s={state} />
      </form>
    );
  }
  // Sohbet tarzı yazma alanı: okurun avatarından çıkan bir konuşma balonu.
  return (
    <form ref={ref} action={action} className="talk-row talk-row-me">
      <Avatar handle={handle} />
      <div className="talk-bubble talk-compose space-y-2">
        <input type="hidden" name="target" value={target} />
        <input type="hidden" name="targetId" value={targetId} />
        <label className="sr-only" htmlFor={`yorum-${target}-${targetId}`}>Yorumun</label>
        <textarea
          id={`yorum-${target}-${targetId}`}
          name="body"
          required
          rows={3}
          maxLength={LIMITS.post}
          placeholder={placeholder}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-dashed border-current/25 pt-2">
          <SpoilerSelect maxVolume={target === "news" ? null : maxVolume} small />
          <button type="submit" disabled={pending} className="talk-send">
            {pending ? "Gönderiliyor…" : <>Gönder <span aria-hidden>➤</span></>}
          </button>
        </div>
        <Msg s={state} />
      </div>
    </form>
  );
}

/* ---------- Başlık / soru formu ---------- */

export function ThreadForm({
  seriesId, volumeId = null, kind = "discussion", maxVolume, titlePlaceholder, cta,
}: {
  seriesId: number; volumeId?: number | null; kind?: "discussion" | "question"; maxVolume: number; titlePlaceholder: string; cta: string;
}) {
  const [state, action, pending] = useActionState(openThread, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="seriesId" value={seriesId} />
      {volumeId && <input type="hidden" name="volumeId" value={volumeId} />}
      <input type="hidden" name="kind" value={kind} />
      <input name="title" required minLength={6} maxLength={LIMITS.threadTitle} placeholder={titlePlaceholder} className="mag-input w-full" />
      <textarea name="body" rows={3} maxLength={LIMITS.threadBody} placeholder="Ayrıntı (isteğe bağlı)" className="mag-input w-full" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SpoilerSelect maxVolume={maxVolume} />
        <button type="submit" disabled={pending} className="btn-primary text-xs disabled:opacity-50">{pending ? "Gönderiliyor…" : cta}</button>
      </div>
      <Msg s={state} />
    </form>
  );
}

/* ---------- Bildirimler ---------- */

export function ReadAllButton() {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button type="button" disabled={pending} onClick={() => start(async () => { await readAllNotifications(); router.refresh(); })} className="glass-btn text-xs">
      Tümünü okundu say
    </button>
  );
}

/* ---------- Yönetim: Ayın Serisi ---------- */

export function ClubForm() {
  const [state, action, pending] = useActionState(startClub, {});
  return (
    <form action={action} className="mag-panel space-y-2 p-4">
      <h3 className="font-display text-lg">Ayın Serisi başlat</h3>
      <p className="text-xs text-muted">Sabitlenmiş bir ortak okuma başlığı açar; seriyi takip eden ve kitaplığında tutan herkese bildirim gider.</p>
      <input name="slug" required placeholder="Seri kısa adı (ör. berserk)" className="mag-input w-full" />
      <input name="title" maxLength={LIMITS.threadTitle} placeholder="Başlık (boş bırakılırsa otomatik)" className="mag-input w-full" />
      <textarea name="body" rows={3} placeholder="Açıklama (boş bırakılırsa otomatik)" className="mag-input w-full" />
      <button type="submit" disabled={pending} className="btn-primary text-xs">Başlat</button>
      <Msg s={state} />
      {state.href && <Link href={state.href} className="book-a text-xs">Başlığa git →</Link>}
    </form>
  );
}
