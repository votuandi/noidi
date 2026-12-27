import { playerCopy } from "@/content/player";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { adminCopy, formatAdminDate } from "@/content/admin";
import { placementCopy } from "@/content/placement";
import { requireAdmin } from "@/lib/auth/session";
import { getSystemLesson } from "@/features/admin/data";
import { listAdminPlacementItems } from "@/features/placement/data";
import { LICENSES, SOURCES, formatDurationMs, parseStatusFilter, publishBlockers } from "@/features/admin/review";
import { AdminPage } from "@/features/admin/components/admin-page";
import { ButtonLink } from "@/features/admin/components/button-link";
import { LessonSection } from "@/features/admin/components/lesson-header";
import { LessonStatusBadge } from "@/features/admin/components/lesson-status-badge";
import { PlacementMarker } from "@/features/admin/components/placement-marker";
import { ReviewForm } from "@/features/admin/components/review-form";
import { StateNotice } from "@/features/admin/components/state-notice";
import { StatusActions } from "@/features/admin/components/status-actions";

const copy = adminCopy.review;
export const metadata = { title: copy.metadataTitle };

async function SystemLesson({ params }: Pick<PageProps<"/admin/lessons/system/[slug]">, "params">) {
  const { slug } = await params;
  const admin = await requireAdmin(`/admin/lessons/system/${slug}`);
  const [result, placementItems] = await Promise.all([
    getSystemLesson(slug),
    listAdminPlacementItems(admin).catch(() => []),
  ]);
  if (result.kind === "not-found") notFound();
  if (result.kind === "error") return <AdminPage title={slug} breadcrumb={[{ label: adminCopy.admin, href: "/admin/dashboard" }, { label: adminCopy.lessons, href: "/admin/lessons?group=system" }]}>
    <StateNotice tone="error" action={<ButtonLink tone="mist" href={`/admin/lessons/system/${slug}`}>{adminCopy.reload}</ButtonLink>}>{adminCopy.databaseError}</StateNotice>
  </AdminPage>;
  const { lesson, transcript, hasContent, review, events, publishedVersion, listeningStats } = result.data;
  const blockers = publishBlockers({ review, source: lesson.source, license: lesson.license, hasContent });
  const source = SOURCES.find((value) => value === lesson.source);
  const license = LICENSES.find((value) => value === lesson.license);
  const info = [
    [copy.topic, lesson.topic], [copy.columns.cefr, lesson.cefr], [copy.columns.accent, lesson.accent],
    [copy.columns.duration, formatDurationMs(lesson.duration_ms)], [copy.wpm, copy.wordsPerMinute(lesson.wpm)],
    [copy.source, source ? copy.sources[source] : copy.missing], [copy.license, license ? copy.licenses[license] : copy.missing],
    [copy.columns.version, copy.version(lesson.version)], [copy.columns.updated, formatAdminDate(lesson.updated_at)],
  ];
  return <AdminPage title={lesson.title} breadcrumb={[{ label: adminCopy.admin, href: "/admin/dashboard" }, { label: adminCopy.lessons, href: "/admin/lessons?group=system" }, { label: lesson.title }]}>
    <div className="-mt-5 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
      <span className="break-all">{lesson.slug}</span><span aria-hidden>{adminCopy.separator}</span><LessonStatusBadge status={lesson.status} /><span>{copy.version(lesson.version)}</span>
    </div>
    <LessonSection title={copy.info}>
      <dl className="grid gap-x-8 gap-y-3 md:grid-cols-2">{info.map(([label, value]) => <div key={label}>
        <dt className="text-sm text-ink-soft">{label}</dt><dd className="text-base break-words text-ink">{value}</dd>
      </div>)}</dl>
    </LessonSection>
    <LessonSection title={copy.listeningStats.heading}>
      <div className="flex flex-col gap-4">
        {listeningStats.learnerCount === 0 ? (
          <StateNotice>{copy.listeningStats.empty}</StateNotice>
        ) : (
          <>
            <dl className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-ink/10 bg-mist/50 p-4">
                <dt className="text-sm text-ink-soft">{copy.listeningStats.learnerCount}</dt>
                <dd className="mt-1 font-display text-2xl font-bold tabular-nums text-ink">{listeningStats.learnerCount}</dd>
              </div>
              <div className="rounded-2xl border border-ink/10 bg-mist/50 p-4">
                <dt className="text-sm text-ink-soft">{copy.listeningStats.avgScore}</dt>
                <dd className="mt-1 font-display text-2xl font-bold tabular-nums text-azure">
                  {listeningStats.avgScore !== null ? `${listeningStats.avgScore.toFixed(1)}%` : copy.missing}
                </dd>
              </div>
              <div className="rounded-2xl border border-ink/10 bg-mist/50 p-4">
                <dt className="text-sm text-ink-soft">{copy.listeningStats.topMissed}</dt>
                <dd className="mt-1 font-display text-2xl font-bold tabular-nums text-ink">{listeningStats.topMissed.length}</dd>
              </div>
            </dl>
            {listeningStats.topMissed.length > 0 ? (
              <div className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold text-ink">{copy.listeningStats.topMissed}</h3>
                <ol className="flex flex-col gap-2">
                  {listeningStats.topMissed.map((item) => (
                    <li key={item.segmentId} className="flex flex-col gap-1 rounded-2xl border border-ink/10 bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink-soft">{item.speaker ?? item.segmentId}</span>
                        <span className="rounded-full bg-mist px-3 py-0.5 text-xs font-semibold text-ink tabular-nums">
                          {copy.listeningStats.missCount(item.missCount)}
                        </span>
                      </div>
                      {item.text ? (
                        <p lang="en" className="text-base leading-relaxed text-ink">“{item.text}”</p>
                      ) : null}
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <p className="text-sm text-ink-soft">{copy.listeningStats.emptyMissed}</p>
            )}
          </>
        )}
        <p className="text-xs text-ink-soft">{copy.listeningStats.privacyNote}</p>
      </div>
    </LessonSection>
    <LessonSection title={copy.heading(lesson.version)}>
      <div className="flex flex-col gap-6">
        {lesson.status === "published" && publishedVersion !== null && lesson.version > publishedVersion ? <p className="text-sm text-ink-soft">{copy.pendingVersion(publishedVersion, lesson.version)}</p> : null}
        {lesson.status === "published" ? <div className="flex flex-wrap items-center gap-3"><p className="text-sm text-ink-soft">{copy.publishedNote}</p><ButtonLink tone="mist" href={`/lesson/${lesson.slug}`}>{copy.viewInLibrary}</ButtonLink></div> : null}
        <ReviewForm key={`${lesson.id}-${lesson.version}`} lessonId={lesson.id} version={lesson.version} slug={lesson.slug} review={review} source={lesson.source} license={lesson.license} revision={`${lesson.version}-${lesson.updated_at}`} />
        <div className="flex flex-wrap items-center gap-3">
          <ButtonLink tone="mist" href={`/admin/lessons/${slug}/preview?source=db`}>{playerCopy.preview.button}</ButtonLink>
          <ButtonLink tone="mist" href={`/admin/lessons/${slug}/shadow-passages?source=db`}>{adminCopy.shadowPassages.button}</ButtonLink>
        </div>
        <StatusActions lessonId={lesson.id} version={lesson.version} slug={lesson.slug} status={lesson.status} blockers={blockers} publishedVersion={publishedVersion} />
      </div>
    </LessonSection>
    <LessonSection title={placementCopy.admin.markerTitle}>
      <PlacementMarker
        lessonId={lesson.id}
        segments={(transcript ?? []).map((line) => ({
          id: line.id,
          speaker: line.speaker,
          text: line.text,
        }))}
        allPlacementItems={placementItems}
      />
    </LessonSection>
    <LessonSection title={copy.transcript}>
      {transcript ? <ol className="flex flex-col gap-4">{transcript.map((line) => <li key={line.id}>
        <p className="text-sm font-semibold text-ink-soft">{line.speaker}</p>
        <p lang="en" className="text-lg leading-relaxed text-ink">{line.text}</p><p className="text-base text-ink-soft">{line.vi}</p>
      </li>)}</ol> : <StateNotice>{copy.unreadable}</StateNotice>}
    </LessonSection>
    <LessonSection title={copy.history}>
      {events.length ? <ol className="divide-y divide-ink/10 rounded-2xl border border-ink/10">{events.map((event) => {
        const from = parseStatusFilter(event.from_status);
        const to = parseStatusFilter(event.to_status);
        return <li key={event.id} className="p-4 text-sm break-words text-ink">
          <time dateTime={event.created_at}>{formatAdminDate(event.created_at)}</time>{adminCopy.separator}{event.actor_email ?? copy.unknownActor}{adminCopy.separator}
          {copy.transition(from ? adminCopy.statuses[from] : adminCopy.missing, to ? adminCopy.statuses[to] : adminCopy.missing)}
        </li>;
      })}</ol> : <p className="text-sm text-ink-soft">{copy.emptyHistory}</p>}
    </LessonSection>
  </AdminPage>;
}

export default function SystemLessonPage({ params }: PageProps<"/admin/lessons/system/[slug]">) {
  return <Suspense fallback={<div className="h-28 animate-pulse rounded-2xl bg-mist motion-reduce:animate-none" aria-hidden />}><SystemLesson params={params} /></Suspense>;
}
