import { Suspense } from "react";
import { adminCopy } from "@/content/admin";
import { getNewLessonContext } from "@/features/admin/data";
import { AdminPage } from "@/features/admin/components/admin-page";
import { NewLessonTabs } from "@/features/admin/components/new-lesson-tabs";
import { StateNotice } from "@/features/admin/components/state-notice";

export const metadata = { title: adminCopy.pipeline.createMetadata };

async function NewLessonContent({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const [{ enabled, options, approvedScripts, asrFakeEnabled }, query] = await Promise.all([
    getNewLessonContext(),
    searchParams,
  ]);
  if (!enabled) return <StateNotice>{adminCopy.pipeline.localOnly}</StateNotice>;
  if (!options?.ok) {
    return (
      <StateNotice tone="error">
        {options && !options.ok ? options.error : adminCopy.briefError}
      </StateNotice>
    );
  }
  const initialTab = query.mode === "recorded" ? "recorded" : "tts";
  return (
    <NewLessonTabs
      initialTab={initialTab}
      focusOptions={options.focus}
      approvedScripts={approvedScripts}
      asrFakeEnabled={asrFakeEnabled}
    />
  );
}

export default function NewLessonPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  return (
    <AdminPage
      title={adminCopy.pipeline.create}
      breadcrumb={[
        { label: adminCopy.admin, href: "/admin/dashboard" },
        { label: adminCopy.lessons, href: "/admin/lessons" },
        { label: adminCopy.pipeline.create },
      ]}
    >
      <Suspense fallback={null}>
        <NewLessonContent searchParams={searchParams} />
      </Suspense>
    </AdminPage>
  );
}
