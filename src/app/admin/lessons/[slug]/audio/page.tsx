import { playerCopy } from "@/content/player";
import { LessonPlayer } from "@/features/player/components/lesson-player";
import { localSegments } from "@/features/admin/preview";
import { ButtonLink } from "@/features/admin/components/button-link";
import { Suspense } from "react";
import Link from "next/link";
import { adminCopy } from "@/content/admin";
import { getAudioTab } from "@/features/admin/data";
import { LessonHeader, LessonSection } from "@/features/admin/components/lesson-header";
import { StateNotice } from "@/features/admin/components/state-notice";
import { AudioRunPanel, RunningAudio } from "@/features/admin/components/audio-run-panel";
import { AudioReport, AudioTranscript } from "@/features/admin/components/audio-report";
import { AudioApprovePanel, AudioApprovalReadOnly } from "@/features/admin/components/audio-approve-panel";
import { RunPoller } from "@/features/admin/components/run-poller";
import { RunHistory } from "@/features/admin/components/run-history";

export const metadata = { title: adminCopy.lessonMetadataTitle };
const copy = adminCopy.audioTab;

function OpenScript({ slug }: { slug: string }) {
  return <Link href={`/admin/lessons/${slug}/script`} className="inline-flex min-h-11 items-center rounded-full border border-ink/20 px-5 font-semibold text-ink">{copy.openScript}</Link>;
}

async function AudioTab({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getAudioTab(slug);
  const lesson = data.lesson.kind === "ok" ? data.lesson.data : null;
  if (!lesson) return <LessonHeader slug={slug} current="audio">{null}</LessonHeader>;
  const audio = data.audio, options = data.voiceOptions?.ok ? data.voiceOptions : null;
  const speakers = (lesson.scriptData?.speakers ?? lesson.brief?.speakers ?? []).map(({ id, name, accent }) => ({ id, name, accent }));
  if (data.scriptState !== "approved" && data.audioState === "missing") return <LessonHeader slug={slug} current="audio">
    <StateNotice action={<OpenScript slug={slug} />}>{copy.locked}</StateNotice>
  </LessonHeader>;
  const current = audio ? { provider: audio.provider, voices: audio.voices, ratePct: audio.ratePct, turnPauseMs: audio.turnPauseMs } : null;
  return <LessonHeader slug={slug} current="audio">
    {data.active?.kind === "audio" ? <RunningAudio run={data.active} label={options?.providers.find((p) => p.name === data.active?.provider)?.label ?? (data.active.provider === "fake" ? "Giả lập (test)" : "Azure Speech")} />
      : data.active ? <><StateNotice>{copy.otherRun}</StateNotice><RunPoller /></>
        : !data.enabled ? <StateNotice>{adminCopy.pipeline.localHint}</StateNotice>
          : data.voiceOptions && !data.voiceOptions.ok ? <StateNotice tone="error">{data.voiceOptions.error}</StateNotice>
            : data.scriptState === "approved" && options ? <>{data.audioState === "missing" ? <StateNotice>{copy.missing}</StateNotice> : null}<AudioRunPanel slug={slug} options={options} speakers={speakers} current={current} hasAudio={data.audioState !== "missing"} latest={data.history[0] ?? null} /></>
              : <StateNotice action={<OpenScript slug={slug} />}>{copy.locked}</StateNotice>}
    {audio && data.audioState !== "invalid" ? <>
      <LessonSection title={copy.player}><LessonPlayer captionScope="preview" lesson={{ annotated: false, audioUrl: `/admin/lessons/${slug}/audio/file/audio.m4a?v=${encodeURIComponent(audio.createdAt)}`, durationMs: audio.durationMs, segments: localSegments(audio.lines, speakers) }} /><ButtonLink tone="mist" href={`/admin/lessons/${slug}/preview`}>{playerCopy.preview.button}</ButtonLink></LessonSection>
      <AudioReport audio={audio} />
      {!data.active ? data.enabled ? <AudioApprovePanel slug={slug} state={data.audioState} audio={{ approval: audio.approval, warnings: audio.warnings }} /> : <AudioApprovalReadOnly slug={slug} state={data.audioState} audio={{ approval: audio.approval, warnings: audio.warnings }} /> : null}
      <LessonSection title={copy.transcript}><AudioTranscript audio={audio} speakers={speakers} /></LessonSection>
    </> : data.audioState === "invalid" ? <StateNotice tone="error">{copy.invalid}</StateNotice> : null}
    <RunHistory history={data.history} />
  </LessonHeader>;
}

export default function AudioPage({ params }: PageProps<"/admin/lessons/[slug]/audio">) {
  return <Suspense fallback={null}><AudioTab params={params} /></Suspense>;
}
