import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/logo";
import { adminCopy } from "@/content/admin";
import { AdminNavLinks } from "./admin-nav-links";

const navFallback = <div className="mt-2 h-24 animate-pulse rounded-xl bg-mist motion-reduce:animate-none" aria-hidden />;

export function AdminSidebar({ footer }: { footer: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Logo href="/admin/dashboard" label={adminCopy.logoLabel} className="min-h-11" />
      <p className="mt-6 px-3 text-sm font-semibold tracking-wide text-ink-soft uppercase">{adminCopy.admin}</p>
      <Suspense fallback={navFallback}><AdminNavLinks /></Suspense>
      <div className="mt-auto border-t border-ink/10 pt-4">{footer}</div>
    </div>
  );
}
