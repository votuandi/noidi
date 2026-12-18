import { Suspense } from "react";
import type { Metadata } from "next";
import { adminCopy } from "@/content/admin";
import { getAiSettingsPageData } from "@/features/admin/ai-settings";
import { AdminPage } from "@/features/admin/components/admin-page";
import { AiSettingsClient } from "@/features/admin/components/ai-settings-client";

export const metadata: Metadata = {
  title: adminCopy.aiSettingsPage.metadataTitle,
};

const loading = (
  <div className="flex flex-col gap-6" aria-hidden>
    <div className="h-36 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
    <div className="h-56 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
    <div className="h-72 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
  </div>
);

async function AiSettingsContent() {
  const data = await getAiSettingsPageData();
  return <AiSettingsClient initialData={data} />;
}

export default function AdminAiSettingsPage() {
  return (
    <AdminPage
      title={adminCopy.aiSettings}
      breadcrumb={[
        { label: adminCopy.admin, href: "/admin/dashboard" },
        { label: adminCopy.aiSettings },
      ]}
    >
      <Suspense fallback={loading}>
        <AiSettingsContent />
      </Suspense>
    </AdminPage>
  );
}
