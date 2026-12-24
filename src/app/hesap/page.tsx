import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/app/hesap-islemleri";
import { DeleteForm, PasswordForm, ProfileForm, ResendForm } from "@/components/AccountForms";
import { AccountTabs } from "@/components/AccountTabs";
import { PageBand, PageHero } from "@/components/PageBand";
import { requireUser } from "@/lib/auth";
import { mailReady } from "@/lib/mail";

export const metadata: Metadata = { title: "Hesap", robots: { index: false } };

export default async function Page() {
  const user = await requireUser("/hesap");
  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[
          { label: "Ana sayfa", href: "/" },
          { label: "Kitaplığım", href: "/kitapligim" },
          { label: "Profil Ayarları" },
        ]}
        eyebrow={
          <span className={`mag-badge ${user.verified ? "mag-badge-ok" : "mag-badge-ink"}`}>
            {user.verified ? "E-posta doğrulandı" : "Doğrulama bekliyor"}
          </span>
        }
        title="Profil Ayarları"
        subtitle={user.email}
      >
        <AccountTabs at="/hesap" />
      </PageHero>

      <PageBand tone="wh">
        <div className="mx-auto max-w-2xl space-y-6">
          <section className="mag-panel p-5 sm:p-6">
            <h2 className="font-display text-xl">Oturum &amp; E-posta</h2>
            <p className="mt-1.5 text-sm font-bold">{user.email}</p>
            <p className="mt-1 text-sm text-muted">
              {user.verified
                ? "Adresin doğrulandı."
                : mailReady()
                  ? "Adresin doğrulanmadı. Alarmların e-postayla gelmesi için doğrula."
                  : "E-posta gönderimi henüz açık değil. Alarmların sitede, Alarmlarım sayfasında görünür."}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {!user.verified && mailReady() && <ResendForm />}
              <form action={logout}>
                <button className="glass-btn text-xs">Çıkış yap</button>
              </form>
            </div>
          </section>

          <section className="mag-panel p-5 sm:p-6">
            <h2 className="font-display text-xl">Paylaşılabilir raf &amp; bildirimler</h2>
            {user.handle && user.shelfPublic && (
              <p className="mt-2 rounded-2xl border border-[var(--glass-border)] bg-[var(--mag-yl-bg)] px-3.5 py-2 text-sm text-[var(--mag-yl-ink)]">
                Herkese açık rafın:{" "}
                <Link href={`/raf/${user.handle}`} className="font-extrabold underline decoration-2 underline-offset-3">
                  /raf/{user.handle}
                </Link>
              </p>
            )}
            <div className="mt-4">
              <ProfileForm handle={user.handle} shelfPublic={user.shelfPublic} wishlistDigest={user.wishlistDigest} />
            </div>
          </section>

          <section className="mag-panel p-5 sm:p-6">
            <h2 className="mb-4 font-display text-xl">Parola değiştir</h2>
            <PasswordForm />
          </section>

          <section className="mag-panel border-[var(--mag-cover-bg)] p-5 sm:p-6">
            <h2 className="font-display text-xl text-price">Hesabı sil</h2>
            <p className="mt-1 mb-4 text-sm text-muted">Koleksiyonun, favorilerin ve alarmların da silinir. Geri alınamaz.</p>
            <DeleteForm />
          </section>
        </div>
      </PageBand>
    </>
  );
}
