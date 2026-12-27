"use client";
import { startTransition, useActionState, useEffect, useState } from "react";
import { bulkMatches, type Result } from "@/app/yonetim/islemler";
import { adminToast } from "./AdminForm";

const boxes = () => [...document.querySelectorAll<HTMLInputElement>('input[name="secim"]')];

/** Seçili ürünlere tek seferde işlem uygular. Kutular listede durur, form="toplu" ile bu forma bağlıdır. */
export function AdminBulkBar({ total }: { total: number }) {
  const [n, setN] = useState({ all: 0, on: 0, linked: 0 });
  const [st, run, pending] = useActionState(async (s: Result, f: FormData) => {
    const r = await bulkMatches(s, f);
    adminToast(r);
    return r;
  }, {});
  const count = () => {
    const b = boxes(), on = b.filter((x) => x.checked);
    setN({ all: b.length, on: on.length, linked: on.filter((x) => !x.value.endsWith(":")).length });
  };
  useEffect(() => {
    count();
    const onChange = (e: Event) => { if ((e.target as HTMLInputElement).name === "secim") count(); };
    document.addEventListener("change", onChange);
    return () => document.removeEventListener("change", onChange);
  }, [st, total]);
  const pick = (test: (b: HTMLInputElement) => boolean) => { boxes().forEach((b) => { b.checked = test(b); }); count(); };

  return (
    <form
      id="toplu"
      className="yp-bulk"
      onSubmit={(e) => {
        e.preventDefault();
        const btn = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        if (pending || !btn || (btn.dataset.ask && !window.confirm(btn.dataset.ask))) return;
        const data = new FormData(e.currentTarget, btn);
        startTransition(() => run(data));
      }}
    >
      <label className="flex items-center gap-2">
        <input type="checkbox" className="size-[17px]" checked={n.all > 0 && n.on === n.all} onChange={(e) => { const on = e.target.checked; pick(() => on); }} />
        {n.on ? `${n.on} seçili` : "Tümünü seç"}
      </label>
      <button type="button" className="glass-btn" onClick={() => pick((b) => Number(b.dataset.uyum) >= 85)}>%85 ve üstü uyumu seç</button>
      <span className="yp-bar sm:ml-auto">
        <button name="islem" value="bagla" disabled={pending || !n.linked} className="btn-primary">Önerilere bağla{n.linked ? ` (${n.linked})` : ""}</button>
        <button name="islem" value="sayfa" disabled={pending || !n.on} className="glass-btn" data-ask={`${n.on} ürün için yeni sayfa açılsın mı?`}>Yeni sayfa aç</button>
        <button name="islem" value="gizle" disabled={pending || !n.on} className="glass-btn glass-btn-danger" data-ask={`${n.on} ürün "manga değil" olarak gizlensin mi?`}>Gizle</button>
        {pending && <span role="status" className="text-muted">İşleniyor…</span>}
      </span>
    </form>
  );
}
