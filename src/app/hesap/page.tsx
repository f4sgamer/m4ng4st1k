import type { Metadata } from "next";
import Link from "next/link";
import { AccountTabs } from "@/components/AccountTabs";
import { DeleteForm, PasswordForm, ProfileForm, ResendForm } from "@/components/AccountForms";
import { logout } from "@/app/hesap-islemleri";
import { requireUser } from "@/lib/auth";
import { mailReady } from "@/lib/mail";

export const metadata: Metadata = { title: "Hesap", robots: { index: false } };

export default async function Page() {
  const user = await requireUser("/hesap");
  return (
    <>
      <AccountTabs at="/hesap" />
      <div className="narrow space-y-10">
        <section>
          <p>{user.email}</p>
          <p className="mb-4 text-sm text-muted">{user.verified ? "Adresin doğrulandı." : mailReady() ? "Adresin doğrulanmadı. Alarmların e-postayla gelmesi için doğrula." : "E-posta gönderimi henüz açık değil. Alarmların sitede, Fiyat alarmlarım sayfasında görünür."}</p>
          {!user.verified && mailReady() && <ResendForm />}
          <form action={logout} className="mt-4"><button className="cursor-pointer underline underline-offset-4">Çıkış yap</button></form>
        </section>
        <section>
          <h2 className="mb-2 text-lg font-semibold">Paylaşılabilir raf & bildirimler</h2>
          {user.handle && user.shelfPublic && (
            <p className="mb-4 text-sm">
              Herkese açık rafın: <Link href={`/raf/${user.handle}`} className="font-semibold underline underline-offset-4">/raf/{user.handle}</Link>
            </p>
          )}
          <ProfileForm handle={user.handle} shelfPublic={user.shelfPublic} wishlistDigest={user.wishlistDigest} />
        </section>
        <section><h2 className="mb-4 text-lg font-semibold">Parola değiştir</h2><PasswordForm /></section>
        <section><h2 className="mb-2 text-lg font-semibold">Hesabı sil</h2><p className="mb-4 text-sm text-muted">Koleksiyonun, favorilerin ve alarmların da silinir. Geri alınamaz.</p><DeleteForm /></section>
      </div>
    </>
  );
}
