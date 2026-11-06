import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { authCopy } from "@/content/auth";
import { loginErrorFromParam } from "@/lib/auth/login-state";
import { safeNextPath } from "@/lib/auth/next-path";
import { getCurrentUser } from "@/lib/auth/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Đăng nhập · NóiĐi" };
type SearchParams = Promise<{ next?: string | string[]; error?: string | string[] }>;

async function LoginGate({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  if (await getCurrentUser()) redirect(next);
  return <LoginForm next={next} initialError={loginErrorFromParam(params.error)} />;
}

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="flex min-h-full flex-1 bg-mist px-5 py-10 sm:py-16">
      <div className="mx-auto flex w-full max-w-md flex-col gap-8">
        <Logo href="/" label={authCopy.login.logoLabel} />
        <div className="flex w-full flex-col gap-6 rounded-3xl bg-white p-6 shadow sm:p-8">
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink">{authCopy.login.title}</h1>
            <p className="text-base text-ink-soft">{authCopy.login.description}</p>
          </div>
          <Suspense fallback={<div className="h-96 w-full animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" aria-hidden />}>
            <LoginGate searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
