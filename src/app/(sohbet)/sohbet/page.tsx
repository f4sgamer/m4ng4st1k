import { Reply } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { Sticker } from "@/components/chat/Sticker";
import { currentUser } from "@/lib/auth";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Manga Sohbet Odaları — Türkçe Manga ve Anime Sohbeti",
  description: "Türkçe manga okurlarının canlı sohbet odaları: seri konuşmaları, okuma önerileri, fiyat fırsatları, raf fotoğrafları ve anime sohbeti.",
  ogTitle: "Manga Sohbet Odaları",
  path: "/sohbet",
  keywords: ["manga sohbet", "anime sohbet", "manga chat", "türkçe manga topluluğu"],
});

const TIPS: [ReactNode, string][] = [
  ["@", "yazıp kişiyi etiketle"], [":", "ile emoji ara (:ateş)"], ["||metin||", "spoiler olarak gizle"], [<Reply key="alinti" />, "mesajı alıntılayıp cevapla"], ["Ctrl K", "başka sohbet bul"], ["Alt ↑↓", "sohbetler arasında gez"],
];

export default async function ChatHome() {
  const user = await currentUser();
  return (
    <section className="ch-welcome">
      <div className="ch-welcome-stk" aria-hidden><Sticker id="efsane" /></div>
      <h1>Manga sohbeti</h1>
      <p>Bir oda seç ve muhabbete katıl. Emoji, GIF, çıkartma, fotoğraf, anket; hepsi burada.</p>
      {!user && <Link href="/giris?don=%2Fsohbet" className="btn-primary text-sm">Yazmak için giriş yap</Link>}
      <ul>{TIPS.map(([k, t]) => <li key={t}><kbd>{k}</kbd>{t}</li>)}</ul>
      <p className="text-xs">Mesajlardan yazan kişi sorumludur. <Link href="/topluluk/kurallar" className="underline">Topluluk kuralları</Link> · <Link href="/gizlilik#sohbet-sorumluluk" className="underline">Sorumluluk reddi</Link></p>
    </section>
  );
}
