import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { adminCopy, formatAdminDate } from "@/content/admin";
import { getProductionLesson } from "@/features/admin/data";
import type { BriefView, ProductionLessonDetail } from "@/features/admin/content-dir";
import { AdminPage } from "@/features/admin/components/admin-page";
import { ScriptBadge } from "@/features/admin/components/script-badge";
import { StateNotice } from "@/features/admin/components/state-notice";

export const metadata: Metadata = { title: adminCopy.lessonMetadataTitle };
const loading = <div className="h-28 animate-pulse rounded-2xl bg-mist motion-reduce:animate-none" aria-hidden />;
const codeClass = "rounded bg-mist px-1.5 text-sm";

function LessonSection({ title, children }: { title: string; children: ReactNode }) {
  return <section><h2 className="font-display text-2xl font-bold text-ink">{title}</h2><div className="mt-4">{children}</div></section>;
}

function Brief({ brief }: { brief: BriefView | null }) {
  if (!brief) return <StateNotice tone="error">{adminCopy.briefError}</StateNotice>;
  return <dl className="grid gap-4 rounded-3xl bg-mist p-5 sm:grid-cols-[10rem_1fr] sm:p-8">
    <dt className="text-sm font-semibold text-ink-soft">{adminCopy.topic}</dt><dd className="text-base text-ink">{brief.topic}</dd>
    <dt className="text-sm font-semibold text-ink-soft">{adminCopy.columns.cefr}</dt><dd className="text-base text-ink">{brief.cefr}</dd>
    <dt className="text-sm font-semibold text-ink-soft">{adminCopy.situation}</dt><dd lang="en" className="text-base text-ink">{brief.situation}</dd>
    <dt className="text-sm font-semibold text-ink-soft">{adminCopy.speakers}</dt>
    <dd className="text-base text-ink">{brief.speakers.map((speaker) => <p key={speaker.id}>{speaker.name}{" — "}<span lang="en">{speaker.role}</span>{adminCopy.separator}{speaker.accent}</p>)}</dd>
    <dt className="text-sm font-semibold text-ink-soft">{adminCopy.pronunciation}</dt><dd className="text-base text-ink">{brief.focus.join(", ")}</dd>
  </dl>;
}

function Script({ lesson }: { lesson: ProductionLessonDetail }) {
  if (lesson.script === "missing") return <StateNotice>{adminCopy.missingScript}<code className={codeClass}>{adminCopy.scriptCommand(lesson.slug)}</code>{adminCopy.period}</StateNotice>;
  if (!lesson.scriptData) return <StateNotice tone="error">{adminCopy.scriptError}</StateNotice>;
  const speakers = new Map(lesson.scriptData.speakers.map((speaker) => [speaker.id, speaker.name]));
  return <ol className="flex flex-col gap-4">{lesson.scriptData.lines.map((line) => <li key={line.id}>
    <p className="text-sm font-semibold text-ink-soft">{speakers.get(line.speaker) ?? line.speaker}</p>
    <p lang="en" className="text-lg leading-relaxed text-ink">{line.text}</p>
  </li>)}</ol>;
}

function Approval({ lesson }: { lesson: ProductionLessonDetail }) {
  return <p className="text-sm text-ink-soft">
    {lesson.script === "approved" && lesson.approval
      ? adminCopy.approvedBy(lesson.approval.by, formatAdminDate(lesson.approval.at))
      : <>{lesson.script === "modified" ? adminCopy.modifiedApproval : adminCopy.draftApproval}<code className={codeClass}>{adminCopy.approveCommand(lesson.slug)}</code>{adminCopy.period}</>}
  </p>;
}

async function LessonDetail({ params }: Pick<PageProps<"/admin/lessons/[slug]">, "params">) {
  const { slug } = await params;
  const result = await getProductionLesson(slug);
  if (result.kind === "not-found") notFound();
  const title = result.kind === "ok" ? result.data.title ?? slug : slug;
  return <AdminPage title={title} breadcrumb={[
    { label: adminCopy.admin, href: "/admin/dashboard" },
    { label: adminCopy.lessons, href: "/admin/lessons" },
    { label: title },
  ]}>
    {result.kind === "unavailable" ? <StateNotice>{adminCopy.localOnly}</StateNotice> : <>
      <div className="-mt-5 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
        <span className="break-all">{slug}</span><span aria-hidden>{adminCopy.separator}</span><span>{result.data.cefr || adminCopy.missing}</span><span aria-hidden>{adminCopy.separator}</span><ScriptBadge state={result.data.script} />
      </div>
      <LessonSection title={adminCopy.brief}><Brief brief={result.data.brief} /></LessonSection>
      <LessonSection title={adminCopy.script}><Script lesson={result.data} /></LessonSection>
      {result.data.scriptData ? <>
        <LessonSection title={adminCopy.vocabulary}><ul className="flex flex-wrap gap-2">{result.data.scriptData.vocab.map((word, index) => <li key={`${word.lineId}-${index}`} lang="en" className="rounded-full bg-mist px-3 py-1 text-sm text-ink">{word.term}</li>)}</ul></LessonSection>
        <LessonSection title={adminCopy.keyPoints}><ul lang="en" className="flex list-disc flex-col gap-2 pl-5 text-base">{result.data.scriptData.keyPoints.map((point, index) => <li key={index}>{point}</li>)}</ul></LessonSection>
        <LessonSection title={adminCopy.focus}><ul className="flex flex-col gap-2 text-base text-ink">{result.data.scriptData.focus.map((focus, index) => <li key={index}>{adminCopy.focusLine(focus.point, focus.lineIds)}</li>)}</ul></LessonSection>
        <Approval lesson={result.data} />
      </> : null}
    </>}
  </AdminPage>;
}

export default function LessonPage({ params }: PageProps<"/admin/lessons/[slug]">) {
  return <Suspense fallback={loading}><LessonDetail params={params} /></Suspense>;
}
