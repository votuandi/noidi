import { Suspense } from "react";
import { adminCopy } from "@/content/admin";
import { getPipelineContext, getScriptTab } from "@/features/admin/data";
import { LessonHeader, LessonSection } from "@/features/admin/components/lesson-header";
import { StateNotice } from "@/features/admin/components/state-notice";
import { RunningScript, ScriptRunPanel } from "@/features/admin/components/script-run-panel";
import { CheckReport } from "@/features/admin/components/check-report";
import { ScriptEditor, ScriptReadOnly } from "@/features/admin/components/script-editor";
import { ApprovePanel, ApprovalReadOnly } from "@/features/admin/components/approve-panel";
import { RunHistory } from "@/features/admin/components/run-history";
import { RunPoller } from "@/features/admin/components/run-poller";

export const metadata = { title: adminCopy.lessonMetadataTitle };
async function ScriptTab({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [data, context] = await Promise.all([getScriptTab(slug), getPipelineContext(`/admin/lessons/${slug}/script`)]);
  const lesson = data.lesson.kind === "ok" ? data.lesson.data : null;
  if (!lesson) return <LessonHeader slug={slug} current="script">{null}</LessonHeader>;
  const options = context.options?.ok ? context.options : null;
  const script = lesson.scriptData;
  const state = lesson.script === "approved" || lesson.script === "modified" ? lesson.script : "draft";
  return <LessonHeader slug={slug} current="script">
    {data.active?.kind === "audio" || data.active?.kind === "import" ? <><StateNotice>{adminCopy.audioTab.scriptBusy}</StateNotice><RunPoller /></> : data.active ? <RunningScript run={data.active} label={options?.providers.find((p) => p.name === data.active?.provider)?.label ?? data.active.provider} />
      : !context.enabled ? <StateNotice>{adminCopy.pipeline.localHint}</StateNotice>
        : options ? <ScriptRunPanel slug={slug} options={options} hasScript={lesson.script !== "missing"} latest={data.history[0] ?? null} />
          : <StateNotice tone="error">{context.options && !context.options.ok ? context.options.error : adminCopy.scriptError}</StateNotice>}
    {!data.active && data.report ? <CheckReport report={data.report} /> : null}
    {!data.active && data.checkError ? <StateNotice tone="error">{data.checkError}</StateNotice> : null}
    <LessonSection title={adminCopy.script}>{script
      ? context.enabled && !data.active ? <ScriptEditor slug={slug} script={script} scriptState={state} /> : <ScriptReadOnly script={script} />
      : lesson.script === "missing" && context.enabled ? <StateNotice>{adminCopy.scriptTab.missing}</StateNotice>
        : lesson.script === "missing" ? <StateNotice>{adminCopy.missingScript}<code className="rounded bg-mist px-1.5 text-sm">{adminCopy.scriptCommand(slug)}</code>{adminCopy.period}</StateNotice>
        : <StateNotice tone="error">{adminCopy.scriptError}</StateNotice>}
    </LessonSection>
    {!data.active && script ? context.enabled && data.report ? <ApprovePanel slug={slug} scriptState={state} approval={lesson.approval} report={data.report} /> : <ApprovalReadOnly slug={slug} scriptState={state} approval={lesson.approval} /> : null}
    <RunHistory history={data.history} />
  </LessonHeader>;
}
export default function ScriptPage({ params }: PageProps<"/admin/lessons/[slug]/script">) {
  return <Suspense fallback={null}><ScriptTab params={params} /></Suspense>;
}
