import { LessonSteps } from "@/features/vocab/components/lesson-steps";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { playerCopy } from "@/content/player";
import { libraryCopy } from "@/content/library";
import { requireUser } from "@/lib/auth/session";
import { getLearnLesson } from "@/features/player/data";
import { segmentIndexAt } from "@/features/player/controls";
import { LearnerPlayer } from "@/features/player/components/learner-player";
import { ShadowingStep } from "@/features/shadowing/components/shadowing-step";
import { StateNotice } from "@/features/admin/components/state-notice";
import { ButtonLink } from "@/features/admin/components/button-link";

export const metadata = { title: "Luyện nghe – NóiĐi" };
async function LearnLesson({ params, searchParams }: PageProps<"/lesson/[slug]/learn">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const user = await requireUser(`/lesson/${slug}/learn`);
  const result = await getLearnLesson(user.id, slug);
  if (result.kind === "not-found") notFound();
  if (result.kind === "error") return <StateNotice tone="error" action={<ButtonLink tone="mist" href={`/lesson/${slug}/learn`}>{libraryCopy.reload}</ButtonLink>}>{libraryCopy.loadError}</StateNotice>;
  return <div className="flex max-w-3xl flex-col gap-6">
    <Link href={`/lesson/${slug}`} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-azure"><ArrowLeft className="size-4" aria-hidden />{playerCopy.backToIntro}</Link>
    <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">{result.lesson.title}</h1>
    <LessonSteps mode="learner" initialStep={query.step === "vocab" || !result.hasProgress ? "vocab" : "listen"} vocab={{ slug, version: result.version, audioUrl: result.lesson.audioUrl, durationMs: result.lesson.durationMs, cards: result.vocab, segments: result.lesson.segments, savedTerms: result.savedTerms }}>
    {result.positionMs > 0 ? <p role="status" className="text-sm text-ink-soft">{playerCopy.resumed(segmentIndexAt(result.lesson.segments, result.positionMs) + 1)}</p> : null}
    <LearnerPlayer lesson={result.lesson} initialMs={result.positionMs} version={result.version} />
    <ShadowingStep />
    </LessonSteps>
  </div>;
}
export default function LearnPage(props: PageProps<"/lesson/[slug]/learn">) {
  return <Suspense fallback={<><p className="sr-only" role="status">{libraryCopy.loading}</p><div className="h-64 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" aria-hidden /></>}><LearnLesson {...props} /></Suspense>;
}
