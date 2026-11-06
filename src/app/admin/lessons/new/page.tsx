import { Suspense } from "react";
import { adminCopy } from "@/content/admin";
import { getPipelineContext } from "@/features/admin/data";
import { AdminPage } from "@/features/admin/components/admin-page";
import { BriefForm } from "@/features/admin/components/brief-form";
import { StateNotice } from "@/features/admin/components/state-notice";

export const metadata = { title: adminCopy.pipeline.createMetadata };
async function NewBrief() {
  const { enabled, options } = await getPipelineContext("/admin/lessons/new");
  if (!enabled) return <StateNotice>{adminCopy.pipeline.localOnly}</StateNotice>;
  if (!options?.ok) return <StateNotice tone="error">{options && !options.ok ? options.error : adminCopy.briefError}</StateNotice>;
  return <BriefForm mode="create" focusOptions={options.focus} />;
}
export default function NewLessonPage() {
  return <AdminPage title={adminCopy.pipeline.create} breadcrumb={[{ label: adminCopy.admin, href: "/admin/dashboard" }, { label: adminCopy.lessons, href: "/admin/lessons" }, { label: adminCopy.pipeline.create }]}>
    <Suspense fallback={null}><NewBrief /></Suspense>
  </AdminPage>;
}
