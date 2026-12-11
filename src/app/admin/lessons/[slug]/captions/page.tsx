import { Suspense } from "react";
import { adminCopy } from "@/content/admin";
import { getCaptionsTab } from "@/features/admin/data";
import { getLessonLookupOverview } from "@/features/admin/lookup-data";
import { annotatedSegments, manualCount } from "@/features/admin/annotation-state";
import { AdminPage } from "@/features/admin/components/admin-page";
import { LessonHeader } from "@/features/admin/components/lesson-header";
import { StateNotice } from "@/features/admin/components/state-notice";
import { ButtonLink } from "@/features/admin/components/button-link";
import { CaptionsRunPanel } from "@/features/admin/components/captions-run-panel";
import { RunningScript } from "@/features/admin/components/script-run-panel";
import { AnnotationEditor, LookupStatsSection } from "@/features/admin/components/annotation-editor";
import { CaptionsApprovePanel, CaptionsApprovalReadOnly } from "@/features/admin/components/captions-approve-panel";
import { RunPoller } from "@/features/admin/components/run-poller";
import { RunHistory } from "@/features/admin/components/run-history";

export const metadata = { title: adminCopy.lessonMetadataTitle };
const copy = adminCopy.captionsTab;
async function CaptionsTab({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [data, lookupOverview] = await Promise.all([getCaptionsTab(slug), getLessonLookupOverview(slug)]);
  const lesson = data.lesson.kind === "ok" ? data.lesson.data : null;
  if (!lesson) {
    if (lookupOverview.existsInDb) {
      const title = lookupOverview.title ?? slug;
      return (
        <AdminPage
          title={title}
          breadcrumb={[
            { label: adminCopy.admin, href: "/admin/dashboard" },
            { label: adminCopy.lessons, href: "/admin/lessons" },
            { label: title },
          ]}
        >
          <StateNotice>{adminCopy.localOnly}</StateNotice>
          <LookupStatsSection
            vocabTerms={lookupOverview.vocabTerms}
            lookupCounts={lookupOverview.lookupCounts}
            showVocabTable
          />
        </AdminPage>
      );
    }
    return <LessonHeader slug={slug} current="captions">{null}</LessonHeader>;
  }
  const view = data.annotations, audio = data.audio, options = data.options?.ok ? data.options : null;
  const speakers = lesson.scriptData?.speakers ?? lesson.brief?.speakers ?? [];
  const locked = data.audioState !== "approved";
  const aligned = view && audio && view.segments.length === audio.lines.length && view.segments.every((s, i) => s.id === audio.lines[i].id && s.words.length === audio.lines[i].words.length);
  const audioUrl = `/admin/lessons/${slug}/audio/file/audio.m4a?v=${encodeURIComponent(audio?.createdAt ?? "")}`;
  const showEditor = Boolean(aligned && view && audio && data.annotationState !== "invalid" && data.active?.kind !== "annotate");
  return <LessonHeader slug={slug} current="captions">
    {data.active?.kind === "annotate" ? <RunningScript run={data.active} label={options?.providers.find((p) => p.name === data.active?.provider)?.label ?? data.active.provider} />
      : data.active ? <><StateNotice>{copy.otherRun}</StateNotice><RunPoller /></>
        : !data.enabled ? <StateNotice>{adminCopy.pipeline.localHint}</StateNotice>
          : locked ? <StateNotice action={<ButtonLink tone="mist" href={`/admin/lessons/${slug}/audio`}>{copy.openAudio}</ButtonLink>}>{copy.locked}</StateNotice>
            : data.options && !data.options.ok ? <StateNotice tone="error">{data.options.error}</StateNotice>
              : options ? <CaptionsRunPanel slug={slug} options={options} hasAnnotations={data.annotationState !== "missing"} manualCount={view ? manualCount(view) : 0} latest={data.history[0] ?? null} /> : null}
    {data.annotationState === "invalid" ? <StateNotice tone="error">{copy.invalid}</StateNotice> : data.annotationState === "missing" ? <StateNotice>{copy.missing}</StateNotice> : null}
    {data.annotationState === "stale" && !aligned ? <StateNotice>{copy.stale}</StateNotice> : null}
    {showEditor && view && audio ? <>
      {data.annotationState === "stale" ? <StateNotice>{copy.stale}</StateNotice> : null}
      <AnnotationEditor key={view.generator.createdAt} slug={slug} view={view} audioUrl={audioUrl} editable={data.enabled && !data.active && !locked && data.annotationState !== "stale"} player={{ slug, title: lesson.title ?? slug, audioUrl, durationMs: audio.durationMs, annotated: true, segments: annotatedSegments(audio.lines, speakers, view) }} lookupCounts={lookupOverview.lookupCounts} />
      {!data.active ? data.enabled && !locked ? <CaptionsApprovePanel slug={slug} state={data.annotationState} view={{ approval: view.approval }} /> : <CaptionsApprovalReadOnly slug={slug} state={data.annotationState} view={{ approval: view.approval }} /> : null}
    </> : lookupOverview.existsInDb ? (
      <LookupStatsSection
        vocabTerms={lookupOverview.vocabTerms}
        lookupCounts={lookupOverview.lookupCounts}
        showVocabTable
      />
    ) : null}
    <RunHistory history={data.history} />
  </LessonHeader>;
}
export default function CaptionsPage({ params }: PageProps<"/admin/lessons/[slug]/captions">) {
  return <Suspense fallback={null}><CaptionsTab params={params} /></Suspense>;
}
