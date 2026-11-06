import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SubmitButton } from "@/components/app/submit-button";
import { Logo } from "@/components/logo";
import { authCopy } from "@/content/auth";
import { confirmEmailLink } from "@/lib/auth/actions";
import { safeNextPath } from "@/lib/auth/next-path";

export const metadata: Metadata = {
  title: `${authCopy.confirm.title} · NóiĐi`,
  robots: { index: false, follow: false },
};

type SearchParams = Promise<{
  token_hash?: string | string[];
  type?: string | string[];
  next?: string | string[];
}>;

async function ConfirmationForm({ searchParams }: { searchParams: SearchParams }) {
  const { token_hash, type, next } = await searchParams;
  if (typeof token_hash !== "string" || !token_hash || (type !== "email" && type !== "magiclink" && type !== "signup")) {
    redirect("/login?error=link");
  }
  return (
    <form action={confirmEmailLink}>
      <input type="hidden" name="token_hash" value={token_hash} />
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="next" value={safeNextPath(next)} />
      <SubmitButton tone="blue" pendingLabel={authCopy.confirm.pending} className="w-full">{authCopy.confirm.submit}</SubmitButton>
    </form>
  );
}

export default function ConfirmPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="flex min-h-full flex-1 bg-mist px-5 py-10 sm:py-16">
      <div className="mx-auto flex w-full max-w-md flex-col gap-8">
        <Logo href="/" label={authCopy.login.logoLabel} />
        <div className="flex w-full flex-col gap-6 rounded-3xl bg-white p-6 shadow sm:p-8">
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink">{authCopy.confirm.title}</h1>
            <p className="text-base text-ink-soft">{authCopy.confirm.description}</p>
          </div>
          <Suspense fallback={<div className="h-13 w-full animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" aria-hidden />}>
            <ConfirmationForm searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
