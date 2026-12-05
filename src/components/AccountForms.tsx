"use client";
import Link from "next/link";
import { useActionState } from "react";
import { askReset, changePassword, deleteAccount, doReset, login, register, resendVerify, updateProfile, verifyEmail, type FormState } from "@/app/hesap-islemleri";

type Action = (s: FormState, f: FormData) => Promise<FormState>;

const Field = ({ label, hint, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) => (
  <label className="block">
    <span className="mb-1.5 block text-xs font-extrabold tracking-wide uppercase">{label}</span>
    <input {...p} required className="mag-input w-full" />
    {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
  </label>
);

function Form({ action, submit, children, danger }: { action: Action; submit: string; children?: (s: FormState) => React.ReactNode; danger?: boolean }) {
  const [state, run, pending] = useActionState(action, {});
  return (
    <form action={run} className="space-y-4">
      {children?.(state)}
      {state.error && (
        <p role="alert" className="border-l-4 border-[var(--mag-cover-bg)] bg-[var(--mag-pk-bg)] px-3.5 py-2.5 text-sm font-bold text-[var(--mag-pk-ink)]">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p role="status" className="border-l-4 border-[var(--c-drop)] bg-[var(--mag-gn-bg)] px-3.5 py-2.5 text-sm font-bold text-[var(--mag-gn-ink)]">
          {state.ok}
        </p>
      )}
      <button
        disabled={pending}
        className={`w-full text-sm disabled:opacity-60 sm:w-auto ${
          danger ? "glass-btn glass-btn-danger min-h-11 px-6" : "btn-primary px-6"
        }`}
      >
        {pending ? "Bekle…" : submit}
      </button>
    </form>
  );
}

const NEW = "En az 10 karakter";
export const LoginForm = ({ back }: { back: string }) => (
  <Form action={login} submit="Giriş yap">{(st) => <>
    <input type="hidden" name="don" value={back} />
    <Field key={st.email} label="E-posta" name="email" type="email" autoComplete="email" maxLength={254} defaultValue={st.email} />
    <Field label="Parola" name="parola" type="password" autoComplete="current-password" maxLength={200} />
  </>}</Form>
);
export const RegisterForm = ({ back }: { back: string }) => (
  <Form action={register} submit="Hesap aç">{(st) => <>
    <input type="hidden" name="don" value={back} />
    <Field key={st.email} label="E-posta" name="email" type="email" autoComplete="email" maxLength={254} defaultValue={st.email} />
    <Field label="Parola" name="parola" type="password" autoComplete="new-password" minLength={10} maxLength={200} hint={NEW} />
    <label className="flex min-h-10 cursor-pointer items-start gap-2.5 text-sm">
      <input type="checkbox" name="onay" value="1" required className="mt-1 size-4 shrink-0 accent-(--c-accent)" />
      <span>
        <Link href="/gizlilik" target="_blank" className="book-a">Aydınlatma metnini</Link> okudum.
      </span>
    </label>
  </>}</Form>
);
export const AskResetForm = () => (
  <Form action={askReset} submit="Bağlantı gönder">{() => <Field label="E-posta" name="email" type="email" autoComplete="email" maxLength={254} />}</Form>
);
export const ResetForm = ({ t }: { t: string }) => (
  <Form action={doReset} submit="Parolayı kaydet">{() => <>
    <input type="hidden" name="t" value={t} />
    <Field label="Yeni parola" name="parola" type="password" autoComplete="new-password" minLength={10} maxLength={200} hint={NEW} />
  </>}</Form>
);
export const VerifyForm = ({ t }: { t: string }) => <Form action={verifyEmail} submit="Adresimi doğrula">{() => <input type="hidden" name="t" value={t} />}</Form>;
export const ResendForm = () => <Form action={resendVerify} submit="Doğrulama e-postası gönder" />;
export const PasswordForm = () => (
  <Form action={changePassword} submit="Parolayı değiştir">{() => <>
    <Field label="Şu anki parola" name="parola" type="password" autoComplete="current-password" maxLength={200} />
    <Field label="Yeni parola" name="yeni" type="password" autoComplete="new-password" minLength={10} maxLength={200} hint={NEW} />
  </>}</Form>
);
export const ProfileForm = ({ handle, shelfPublic, wishlistDigest }: { handle: string | null; shelfPublic: boolean; wishlistDigest: boolean }) => (
  <Form action={updateProfile} submit="Profili kaydet">{() => <>
    <label className="block">
      <span className="mb-1.5 block text-xs font-extrabold tracking-wide uppercase">Kullanıcı adı (/raf/kullanici-adi)</span>
      <input name="handle" defaultValue={handle ?? ""} maxLength={24} placeholder="ornek_koleksiyoncu" pattern="[a-z0-9_-]{3,24}" className="mag-input w-full" />
      <span className="mt-1 block text-xs text-muted">3–24 karakter; küçük harf, rakam, tire veya alt çizgi.</span>
    </label>
    <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-medium">
      <input type="checkbox" name="acik" value="1" defaultChecked={shelfPublic} className="size-4 shrink-0 accent-(--c-accent)" />
      <span>Kitaplığımı herkese açık paylaşılabilir yap</span>
    </label>
    <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-medium">
      <input type="checkbox" name="ozet" value="1" defaultChecked={wishlistDigest} className="size-4 shrink-0 accent-(--c-accent)" />
      <span>İstek listemdeki ciltlerde gerçek indirim olduğunda e-posta bildirimi al</span>
    </label>
  </>}</Form>
);
export const DeleteForm = () => (
  <Form action={deleteAccount} submit="Hesabımı kalıcı olarak sil" danger>{() => <Field label="Parola" name="parola" type="password" autoComplete="current-password" maxLength={200} />}</Form>
);
