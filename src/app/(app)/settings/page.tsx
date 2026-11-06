import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { SubmitButton } from "@/components/app/submit-button";
import { authCopy } from "@/content/auth";
import { signOut } from "@/lib/auth/actions";
import { requireUser } from "@/lib/auth/session";

async function AccountSettings() {
  const user = await requireUser("/settings");
  return (
    <section className="mt-8 flex max-w-xl flex-col gap-6 rounded-3xl bg-mist p-6 sm:p-8">
      <h2 className="font-display text-2xl font-bold text-ink">{authCopy.app.account}</h2>
      <dl><dt className="text-sm text-ink-soft">{authCopy.app.email}</dt><dd className="text-base font-semibold break-all text-ink">{user.email}</dd></dl>
      <form action={signOut}>
        <SubmitButton tone="ink" pendingLabel={authCopy.app.signingOut} className="w-full sm:w-auto"><LogOut className="size-5" aria-hidden />{authCopy.app.signOut}</SubmitButton>
      </form>
    </section>
  );
}

export default function SettingsPage() {
  return (
    <>
      <h1 className="font-display text-4xl leading-[1.12] font-extrabold tracking-tight text-ink sm:text-5xl">{authCopy.app.settings}</h1>
      <Suspense fallback={<div className="mt-8 h-56 max-w-xl animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" aria-hidden />}><AccountSettings /></Suspense>
    </>
  );
}
