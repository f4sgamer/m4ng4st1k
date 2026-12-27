"use client";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import type { Result } from "@/app/yonetim/islemler";

/** İşlem sonucu; satır listeden kaybolsa bile AdminShell bunu köşede gösterir. */
export const ADMIN_TOAST = "yonetim:bildirim";
export const adminToast = (r: Result) => {
  if (r.ok ?? r.error) dispatchEvent(new CustomEvent<Result>(ADMIN_TOAST, { detail: r }));
};

type Props = {
  action: (s: Result, f: FormData) => Promise<Result>;
  submit: string;
  pendingText?: string;
  values?: Record<string, string | number>;
  plain?: boolean;
  variant?: "primary" | "secondary" | "danger";
  /** Geri alınamayan işlemlerden önce sorulur. */
  confirm?: string;
  /** Ekleme formları: başarılı olunca alanları boşalt. */
  reset?: boolean;
  /** Kaydet düğmesi, bir alan değişince öne çıkar. */
  quiet?: boolean;
  children?: React.ReactNode;
  className?: string;
};

export function AdminForm({ action, submit, pendingText, values, plain, variant = "primary", confirm: ask, reset, quiet, children, className }: Props) {
  const [dirty, setDirty] = useState(false);
  const [st, run, pending] = useActionState(async (s: Result, f: FormData) => {
    const r = await action(s, f);
    adminToast(r);
    if (!r.error) setDirty(false);
    return r;
  }, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!st.ok) return;
    if (reset) form.current?.reset();
    // Çekmecedeki form kaydedilince çekmece kapanır; bildirim arkasında kalmaz.
    form.current?.closest("dialog")?.close();
  }, [st, reset]);
  const btnCls = plain
    ? "book-a min-h-8 px-1 text-sm"
    : variant === "secondary" || (quiet && !dirty)
      ? "glass-btn"
      : variant === "danger"
        ? "glass-btn glass-btn-danger"
        : "btn-primary";

  return (
    <form
      action={run}
      onInput={quiet ? () => setDirty(true) : undefined}
      onSubmit={(e) => {
        // React, form action bitince alanları sıfırlar; hata durumunda yazılanlar kaybolmasın diye elle gönderilir.
        e.preventDefault();
        if (pending || (ask && !window.confirm(ask))) return;
        const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => run(data));
      }}
      ref={form}
      className={className ?? "inline-flex flex-wrap items-end gap-2"}
    >
      {Object.entries(values ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <span className="yp-wide inline-flex flex-wrap items-center gap-2">
        <button disabled={pending} className={`cursor-pointer disabled:opacity-50 ${btnCls}`}>
          {pending ? (pendingText ?? "İşleniyor…") : submit}
        </button>
        {st.error && !pending && <span role="alert" className="text-sm font-semibold text-price">{st.error}</span>}
      </span>
    </form>
  );
}
