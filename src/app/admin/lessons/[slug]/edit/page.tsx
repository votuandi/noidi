import { Suspense } from "react";
import { adminCopy } from "@/content/admin";
import { getPipelineContext, getProductionLesson } from "@/features/admin/data";
import { LessonHeader } from "@/features/admin/components/lesson-header";
import { BriefForm } from "@/features/admin/components/brief-form";
import { StateNotice } from "@/features/admin/components/state-notice";

export const metadata = { title: adminCopy.lessonMetadataTitle };
async function EditBrief({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [result, context] = await Promise.all([getProductionLesson(slug), getPipelineContext(`/admin/lessons/${slug}/edit`)]);
  return <LessonHeader slug={slug} current="brief">
    {!context.enabled ? <StateNotice>{adminCopy.pipeline.localOnly}</StateNotice>
      : !context.options?.ok ? <StateNotice tone="error">{context.options && !context.options.ok ? context.options.error : adminCopy.briefError}</StateNotice>
        : result.kind === "ok" && result.data.briefInput ? <BriefForm mode="update" slug={slug} initial={result.data.briefInput} focusOptions={context.options.focus} hasScript={result.data.script !== "missing"} />
          : <StateNotice tone="error">{adminCopy.briefError}</StateNotice>}
  </LessonHeader>;
}
export default function EditPage({ params }: PageProps<"/admin/lessons/[slug]/edit">) {
  return <Suspense fallback={null}><EditBrief params={params} /></Suspense>;
}
