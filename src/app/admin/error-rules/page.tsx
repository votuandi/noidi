import { Suspense } from "react";
import type { Metadata } from "next";
import { adminCopy } from "@/content/admin";
import {
  getTtsAvailability,
  listAdminErrorRules,
} from "@/features/admin/error-rules";
import { AdminPage } from "@/features/admin/components/admin-page";
import { ErrorRulesClient } from "@/features/admin/components/error-rules-client";

export const metadata: Metadata = {
  title: adminCopy.errorRulesPage.metadataTitle,
};

const loading = (
  <div className="flex flex-col gap-6" aria-hidden>
    <div className="h-24 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <div className="h-96 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
      <div className="h-[32rem] animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
    </div>
  </div>
);

async function ErrorRulesContent() {
  const [rules, ttsAvailability] = await Promise.all([
    listAdminErrorRules(),
    Promise.resolve(getTtsAvailability()),
  ]);

  return (
    <ErrorRulesClient
      initialRules={rules}
      ttsAvailability={ttsAvailability}
    />
  );
}

export default function AdminErrorRulesPage() {
  return (
    <AdminPage
      title={adminCopy.errorRulesPage.heading}
      breadcrumb={[
        { label: adminCopy.admin, href: "/admin/dashboard" },
        { label: adminCopy.errorRules },
      ]}
    >
      <Suspense fallback={loading}>
        <ErrorRulesContent />
      </Suspense>
    </AdminPage>
  );
}
