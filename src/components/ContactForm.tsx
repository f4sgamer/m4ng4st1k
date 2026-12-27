"use client";
import { useState, useTransition } from "react";
import { sendContact, type ContactState } from "@/app/iletisim/actions";

export function ContactForm({ topics }: { topics: Record<string, string> }) {
  const [st, setSt] = useState<ContactState>({});
  const [pending, start] = useTransition();
  if (st.ok) return <p role="status" className="mag-panel border-l-4 border-l-accent2 p-5 font-bold">{st.ok}</p>;
  return (
    <form
      className="space-y-4"
      // action yerine onSubmit: hata olursa yazılanlar silinmez.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(async () => {
          try { setSt(await sendContact({}, data)); } catch { setSt({ error: "Mesaj gönderilemedi. Bağlantını kontrol edip tekrar dene." }); }
        });
      }}
    >
      <label className="block">
        <span className="adm-lab">Konu</span>
        <select name="konu" required defaultValue="hata" className="adm-in w-full">
          {Object.entries(topics).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="adm-lab">Adın</span>
          <input name="ad" required minLength={2} maxLength={80} autoComplete="name" className="adm-in w-full" />
        </label>
        <label className="block">
          <span className="adm-lab">E-posta adresin</span>
          <input name="email" type="email" required maxLength={254} autoComplete="email" className="adm-in w-full" />
        </label>
      </div>
      <label className="block">
        <span className="adm-lab">Mesajın</span>
        <textarea name="mesaj" required minLength={10} maxLength={4000} rows={7} className="adm-in w-full" placeholder="Hata bildiriyorsan sayfanın bağlantısını da ekle." />
      </label>
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <button disabled={pending} className="btn-primary cursor-pointer text-sm disabled:opacity-50">{pending ? "Gönderiliyor…" : "Gönder"}</button>
      {st.error && <p role="alert" className="text-sm font-bold text-price">{st.error}</p>}
    </form>
  );
}
