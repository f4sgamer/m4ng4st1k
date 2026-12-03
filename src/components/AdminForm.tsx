"use client";
import { useActionState } from "react";
import type { Result } from "@/app/yonetim/islemler";

type Props = { action: (s: Result, f: FormData) => Promise<Result>; submit: string; values?: Record<string, string | number>; plain?: boolean; children?: React.ReactNode; className?: string };

export function AdminForm({ action, submit, values, plain, children, className }: Props) {
  const [st, run, pending] = useActionState(action, {});
  return (
    <form action={run} className={className ?? "inline-flex flex-wrap items-end gap-3"}>
      {Object.entries(values ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <button disabled={pending} className={`cursor-pointer text-sm disabled:opacity-50 ${plain ? "underline underline-offset-4 hover:text-accent" : "bg-accent px-4 py-2 font-semibold text-on-accent"}`}>{pending ? "…" : submit}</button>
      {(st.error ?? st.ok) && <span role="status" className={`text-sm ${st.error ? "text-[#e0594d]" : "text-drop"}`}>{st.error ?? st.ok}</span>}
    </form>
  );
}
