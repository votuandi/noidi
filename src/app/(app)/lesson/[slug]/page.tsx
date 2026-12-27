import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ButtonLink as StartLink } from "@/components/button-link";
import { accentLabel, libraryCopy, topicLabel } from "@/content/library";
import { requireUser } from "@/lib/auth/session";
import { getPublishedLesson } from "@/features/library/data";
import { formatDuration } from "@/features/library/filters";
import { PreviewPlayer } from "@/features/library/components/preview-player";
import { parseSessionSource } from "@/features/today/stats";
import { StateNotice } from "@/features/admin/components/state-notice";
import { ButtonLink } from "@/features/admin/components/button-link";

export const metadata = { title: "Giới thiệu bài – NóiĐi" };
const fallback = <><p className="sr-only" role="status">{libraryCopy.loading}</p><div className="h-44 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" aria-hidden /></>;

async function LessonIntroduction({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  await requireUser("/lesson/" + slug);
  const fromRaw = Array.isArray(query.from) ? query.from[0] : query.from;
  const parsedSource = parseSessionSource(fromRaw);
  const source = parsedSource === "other" ? "library" : parsedSource;
  const result = await getPublishedLesson(slug);
  if (result.kind === "not-found") notFound();
  if (result.kind === "error") return <StateNotice tone="error" action={<ButtonLink tone="mist" href={`/lesson/${slug}`}>{libraryCopy.reload}</ButtonLink>}>{libraryCopy.loadError}</StateNotice>;
  const lesson = result.lesson;
  const meta = [lesson.cefr, libraryCopy.accentChip(accentLabel(lesson.accent)), formatDuration(lesson.durationMs), libraryCopy.wpm(lesson.wpm)];
  return <div className="flex max-w-3xl flex-col gap-6">
    <Link href="/library" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-azure hover:text-azure-deep"><ArrowLeft className="size-4" aria-hidden />{libraryCopy.back}</Link>
    <span className="self-start rounded-full bg-mist px-3 py-1 text-xs font-semibold text-ink">{topicLabel(lesson.topic)}</span>
    <h1 className="font-display text-4xl leading-[1.12] font-extrabold tracking-tight text-ink sm:text-5xl">{lesson.title}</h1>
    {lesson.situation !== null ? <p className="text-lg leading-relaxed text-ink-soft">{lesson.situation}</p> : null}
    <ul className="flex flex-wrap gap-2">{meta.map(label => <li key={label} className="rounded-full bg-mist px-3 py-1 text-sm font-semibold text-ink">{label}</li>)}</ul>
    <PreviewPlayer src={lesson.audioUrl} previewMs={lesson.previewMs} />
    <div><StartLink tone="orange" href={`/lesson/${slug}/learn?from=${source}`} className="w-full sm:w-auto">{libraryCopy.start}</StartLink></div>
  </div>;
}
export default function LessonPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  return <Suspense fallback={fallback}><LessonIntroduction params={params} searchParams={searchParams} /></Suspense>;
}
