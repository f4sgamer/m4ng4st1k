"use client";
import Link from "next/link";
import { useActionState } from "react";
import { askReset, changePassword, deleteAccount, doReset, login, register, resendVerify, verifyEmail, type FormState } from "@/app/hesap-islemleri";

type Action = (s: FormState, f: FormData) => Promise<FormState>;

const Field = ({ label, hint, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) => (
  <label className="block">
    <span className="mb-1 block text-sm">{label}</span>
    <input {...p} required className="w-full border border-line bg-card px-3 py-2.5 text-base" />
    {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
  </label>
);

function Form({ action, submit, children, danger }: { action: Action; submit: string; children?: (s: FormState) => React.ReactNode; danger?: boolean }) {
  const [state, run, pending] = useActionState(action, {});
  return (
    <form action={run} className="space-y-4">
      {children?.(state)}
      {state.error && <p role="alert" className="border-l-2 border-[#d6372a] pl-3 text-sm">{state.error}</p>}
      {state.ok && <p role="status" className="border-l-2 border-drop pl-3 text-sm">{state.ok}</p>}
      <button disabled={pending} className={`cursor-pointer px-6 py-2.5 font-semibold disabled:opacity-60 ${danger ? "border border-[#d6372a] hover:bg-[#d6372a] hover:text-white" : "bg-accent text-on-accent hover:opacity-85"}`}>{pending ? "Bekle…" : submit}</button>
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
    <label className="flex gap-2.5 text-sm"><input type="checkbox" name="onay" value="1" required className="mt-0.5 size-4 accent-(--c-accent)" /><span><Link href="/gizlilik" target="_blank" className="underline">Aydınlatma metnini</Link> okudum.</span></label>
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
export const DeleteForm = () => (
  <Form action={deleteAccount} submit="Hesabımı kalıcı olarak sil" danger>{() => <Field label="Parola" name="parola" type="password" autoComplete="current-password" maxLength={200} />}</Form>
);
