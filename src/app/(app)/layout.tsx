import { Suspense, type ReactNode } from "react";
import { AccountMenu } from "@/components/app/account-menu";
import { AppNav } from "@/components/app/app-nav";
import { Logo } from "@/components/logo";
import { authCopy } from "@/content/auth";
import { getCurrentUser } from "@/lib/auth/session";

async function AccountSlot() {
  const user = await getCurrentUser();
  return user ? <AccountMenu email={user.email} isAdmin={user.isAdmin} /> : null;
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="border-b border-ink/10 bg-white">
        <div className="shell flex h-16 items-center justify-between gap-2 sm:gap-4">
          <Logo href="/library" label={authCopy.app.logoLabel} />
          <Suspense fallback={<div className="h-11 w-48 rounded-full bg-mist/60" aria-hidden />}>
            <AppNav />
          </Suspense>
          <Suspense fallback={<div className="size-11 rounded-full bg-mist" aria-hidden />}><AccountSlot /></Suspense>
        </div>
      </header>
      <main className="shell flex-1 py-10 sm:py-16">{children}</main>
    </>
  );
}
