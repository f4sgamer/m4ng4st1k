"use client";
import { useActionState } from "react";
import type { Result } from "@/app/yonetim/islemler";

type Props = {
  action: (s: Result, f: FormData) => Promise<Result>;
  submit: string;
  pendingText?: string;
  values?: Record<string, string | number>;
  plain?: boolean;
  variant?: "primary" | "secondary" | "danger";
  children?: React.ReactNode;
  className?: string;
};

export function AdminForm({ action, submit, pendingText, values, plain, variant = "primary", children, className }: Props) {
  const [st, run, pending] = useActionState(action, {});
  const btnCls = plain
    ? "book-a min-h-9 px-1 text-sm"
    : variant === "secondary"
      ? "glass-btn text-sm"
      : variant === "danger"
        ? "glass-btn glass-btn-danger text-sm"
        : "btn-primary text-sm";

  return (
    <form action={run} className={className ?? "inline-flex flex-wrap items-end gap-3"}>
      {Object.entries(values ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <button disabled={pending} className={`cursor-pointer disabled:opacity-50 ${btnCls}`}>
        {pending ? (pendingText ?? "İşleniyor…") : submit}
      </button>
      {(st.error ?? st.ok) && (
        <span role="status" className={`text-sm font-bold ${st.error ? "text-price" : "text-drop"}`}>
          {st.error ?? st.ok}
        </span>
      )}
    </form>
  );
}
