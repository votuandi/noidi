import { Suspense } from "react";
import { PencilLine } from "lucide-react";
import { adminCopy } from "@/content/admin";
import { getProductionLesson, getPipelineContext } from "@/features/admin/data";
import { LessonHeader, LessonSection } from "@/features/admin/components/lesson-header";
import { Brief } from "@/features/admin/components/brief-view";
import { ButtonLink } from "@/features/admin/components/button-link";

export const metadata = { title: adminCopy.lessonMetadataTitle };
async function BriefTab({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [result, context] = await Promise.all([getProductionLesson(slug), getPipelineContext(`/admin/lessons/${slug}`)]);
  return <LessonHeader slug={slug} current="brief">
    {result.kind === "ok" ? <>
      <LessonSection title={adminCopy.brief}><Brief brief={result.data.brief} /></LessonSection>
      {context.enabled ? <div><ButtonLink tone="outlineInk" href={`/admin/lessons/${slug}/edit`}><PencilLine className="size-4" aria-hidden />{adminCopy.briefForm.edit}</ButtonLink></div> : null}
    </> : null}
  </LessonHeader>;
}
export default function LessonPage({ params }: PageProps<"/admin/lessons/[slug]">) {
  return <Suspense fallback={null}><BriefTab params={params} /></Suspense>;
}
