import { Suspense } from "react";
import { adminCopy } from "@/content/admin";
import { getTestsTab } from "@/features/admin/data";
import { LessonHeader } from "@/features/admin/components/lesson-header";
import { StateNotice } from "@/features/admin/components/state-notice";
import { ButtonLink } from "@/features/admin/components/button-link";
import { TestsRunPanel } from "@/features/admin/components/tests-run-panel";
import { TestsEditor } from "@/features/admin/components/tests-editor";
import { RunningScript } from "@/features/admin/components/script-run-panel";
import { RunPoller } from "@/features/admin/components/run-poller";
import { RunHistory } from "@/features/admin/components/run-history";
import { TESTS_PARTS } from "@/features/admin/tests-state";

export const metadata = { title: adminCopy.lessonMetadataTitle };
const copy = adminCopy.testsTab;
async function TestsTab({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getTestsTab(slug);
  const lesson = data.lesson.kind === "ok" ? data.lesson.data : null;
  if (!lesson) return <LessonHeader slug={slug} current="tests">{null}</LessonHeader>;
  const options = data.options?.ok ? data.options : null;
  const check = data.check, tests = check?.tests ?? null;
  const approved = data.captionsState === "approved";
  const issues = check?.issues ?? [];
  const errors = issues.filter((i) => i.severity === "error").length, warnings = issues.length - errors;
  const editable = data.enabled && !data.active && approved && check?.state === "ok";
  const manualCount = tests ? TESTS_PARTS.filter((p) => tests.manual[p]).length : 0;
  const latest = data.history[0] ?? null;
  const regen = latest ? { provider: latest.provider, model: latest.model, effort: latest.effort }
    : options ? { provider: options.providers.find((p) => p.name === options.defaultProvider && p.hasKey)?.name ?? options.providers.find((p) => p.hasKey)?.name ?? "",
      model: options.providers.find((p) => p.name === options.defaultProvider)?.defaultModel ?? "", effort: options.defaultEffort } : null;
  const segments = (data.audio?.lines ?? []).map((l) => ({
    id: l.id,
    text: l.text,
    words: l.words.map((w) => w.t),
    wordTimings: l.words.map((w) => ({ t: w.t, s: w.s, e: w.e })),
    startMs: l.startMs,
    endMs: l.endMs,
    vi: data.annotationsVi[l.id],
  }));
  return <LessonHeader slug={slug} current="tests">
    {data.active?.kind === "tests" ? <RunningScript run={data.active} label={options?.providers.find((p) => p.name === data.active?.provider)?.label ?? data.active.provider} />
      : data.active ? <><StateNotice>{copy.otherRun}</StateNotice><RunPoller /></>
        : !data.enabled ? <StateNotice>{adminCopy.pipeline.localHint}</StateNotice>
          : !approved ? <StateNotice action={<ButtonLink tone="mist" href={`/admin/lessons/${slug}/captions`}>{copy.openCaptions}</ButtonLink>}>{copy.locked}</StateNotice>
            : data.options && !data.options.ok ? <StateNotice tone="error">{data.options.error}</StateNotice>
              : options ? <TestsRunPanel slug={slug} options={options} hasTests={check?.state !== "missing" && check?.state !== "invalid" && !!tests} manualCount={manualCount} latest={latest} /> : null}
    {check?.state === "missing" ? <StateNotice>{copy.missing}</StateNotice> : check?.state === "invalid" ? <StateNotice tone="error">{copy.invalid}</StateNotice> : check?.state === "stale" ? <StateNotice>{copy.stale}</StateNotice> : null}
    {check && tests && !data.active ? <>
      <div role="status" className="flex flex-wrap items-center gap-3 text-base font-semibold text-ink">{errors === 0 && check.state === "ok" ? <>{copy.allPass}<ButtonLink tone="mist" href={`/admin/lessons/${slug}/publish`}>{copy.openPublish}</ButtonLink></> : copy.summaryCounts(errors, warnings)}</div>
      <TestsEditor key={tests.generator.createdAt} slug={slug} initial={{ mcq: tests.mcq, gaps: tests.gaps, dictation: tests.dictation, summary: tests.summary, shadow: tests.shadow }} segments={segments} audioUrl={data.audioUrl} durationMs={data.durationMs} issues={issues} editable={editable} regen={regen} />
    </> : null}
    <RunHistory history={data.history} />
  </LessonHeader>;
}
export default function TestsPage({ params }: PageProps<"/admin/lessons/[slug]/tests">) {
  return <Suspense fallback={null}><TestsTab params={params} /></Suspense>;
}
