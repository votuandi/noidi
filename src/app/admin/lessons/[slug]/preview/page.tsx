import { LessonFlow } from "@/features/listening/components/lesson-flow";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Eye } from "lucide-react";
import { playerCopy } from "@/content/player";
import { adminCopy } from "@/content/admin";
import { getPreviewLesson } from "@/features/admin/data";
import { getActiveSpeechThresholds } from "@/lib/scoring/thresholds";
import { TranscriptEditor } from "@/features/admin/components/transcript-editor";
import { AdminPage } from "@/features/admin/components/admin-page";
import { ButtonLink } from "@/features/admin/components/button-link";
import { StateNotice } from "@/features/admin/components/state-notice";

const copy = playerCopy.preview;
async function Preview({ params, searchParams }: PageProps<"/admin/lessons/[slug]/preview">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const [result, speechThresholds] = await Promise.all([
    getPreviewLesson(slug, query.source === "db" ? "db" : null),
    getActiveSpeechThresholds(),
  ]);
  if (result.kind === "not-found") notFound();
  const title = result.kind === "ok" ? result.lesson?.title ?? slug : slug;
  return <AdminPage title={title} breadcrumb={[{ label: adminCopy.admin, href: "/admin/dashboard" }, { label: adminCopy.lessons, href: "/admin/lessons" }, { label: title }]}>
    {result.kind === "error" ? <StateNotice tone="error">{adminCopy.databaseError}</StateNotice> : <>
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-sun/40 p-4 text-sm text-ink"><Eye className="size-5" aria-hidden />{copy.banner}<span className="rounded-full bg-white px-3 py-1 font-semibold">{result.source === "local" ? copy.local : copy.db(result.dbStatus ? adminCopy.statuses[result.dbStatus] : adminCopy.missing, result.version)}</span>{result.hasOther ? <ButtonLink tone="mist" href={`/admin/lessons/${slug}/preview${result.source === "local" ? "?source=db" : ""}`}>{result.source === "local" ? copy.toDb : copy.toLocal}</ButtonLink> : null}</div>
      {result.lesson ? <div className="flex max-w-3xl flex-col gap-6">{/* AdminPage đã có h1 cùng tiêu đề; ở đây chỉ giữ hình thức của trang học. */}<h2 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">{result.lesson.title}</h2><LessonFlow mode="preview" lesson={result.lesson} version={result.version} progress={{ step: "listen", listenPasses: 0 }} hasProgress={false} wantsVocab={false} positionMs={0} mainIdea={result.mainIdea ? { question: result.mainIdea.question, options: result.mainIdea.options } : null} previewAnswer={result.mainIdea?.answer ?? null} mcq={result.previewMcq.map(({ id, kind, question, options }) => ({ id, kind, question, options }))} previewMcq={result.previewMcq} gaps={result.previewGaps.map(({ id, segmentId, wordStart, wordCount }) => ({ id, segmentId, wordStart, wordCount }))} previewGaps={result.previewGaps} dictation={result.previewDictation} summary={result.previewSummary ? { prompt: result.previewSummary.prompt, lang: result.previewSummary.lang } : null} previewSummary={result.previewSummary} shadowSegmentIds={result.shadowSegmentIds} shadowPassages={result.shadowPassages} speechThresholds={speechThresholds} firstRating={null} vocab={{ slug, version: result.version, audioUrl: result.lesson.audioUrl, durationMs: result.lesson.durationMs, cards: result.vocab, segments: result.lesson.segments, savedTerms: [] }} pass2Player={<TranscriptEditor key={`${slug}:${result.source}`} slug={slug} lesson={result.lesson} source={result.source} base={result.base} canSave={result.edit.canSave} reason={result.edit.reason} />} /></div> : <StateNotice action={<ButtonLink tone="mist" href={`/admin/lessons/${slug}/audio`}>{copy.openAudio}</ButtonLink>}>{copy.noAudio}</StateNotice>}
    </>}
  </AdminPage>;
}
export default function PreviewPage(props: PageProps<"/admin/lessons/[slug]/preview">) {
  return <Suspense fallback={null}><Preview {...props} /></Suspense>;
}
