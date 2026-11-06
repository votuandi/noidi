import type { Metadata } from "next";
import { Suspense } from "react";
import { ButtonLink } from "@/components/button-link";
import { authCopy } from "@/content/auth";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Quản trị · NóiĐi", robots: { index: false, follow: false } };

async function AdminGate() {
  const user = await requireAdmin("/admin");
  return (
    <>
      <h1 className="font-display text-4xl leading-[1.12] font-extrabold tracking-tight text-ink sm:text-5xl">{authCopy.app.admin}</h1>
      <p className="mt-4 text-base text-ink-soft">{authCopy.app.adminDescription} {user.email}.</p>
      <ButtonLink href="/library" tone="mist" className="mt-8">{authCopy.app.back}</ButtonLink>
    </>
  );
}

export default function AdminPage() {
  return (
    <main className="shell py-16">
      <Suspense fallback={<div className="h-40 max-w-2xl animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" aria-hidden />}><AdminGate /></Suspense>
    </main>
  );
}
