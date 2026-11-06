import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { adminCopy } from "@/content/admin";
import { AdminAccount } from "@/features/admin/components/admin-account";
import { AdminDrawer } from "@/features/admin/components/admin-drawer";
import { AdminSidebar } from "@/features/admin/components/admin-sidebar";

export const metadata: Metadata = { title: adminCopy.metadataTitle, robots: { index: false, follow: false } };
const accountFallback = <div className="h-24 animate-pulse rounded-xl bg-mist motion-reduce:animate-none" aria-hidden />;
const account = <Suspense fallback={accountFallback}><AdminAccount /></Suspense>;
const headerFallback = <div className="h-16 border-b border-ink/10 bg-white lg:hidden" aria-hidden />;

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col lg:flex-row">
      <aside className="hidden w-72 shrink-0 flex-col border-r border-ink/10 bg-white p-5 lg:sticky lg:top-0 lg:flex lg:h-dvh">
        <AdminSidebar footer={account} />
      </aside>
      <Suspense fallback={headerFallback}><AdminDrawer><AdminSidebar footer={account} /></AdminDrawer></Suspense>
      <main id="admin-main" tabIndex={-1} className="min-w-0 flex-1 outline-none">
        <div className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8 lg:py-10">{children}</div>
      </main>
    </div>
  );
}
