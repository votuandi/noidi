import { Plus } from "lucide-react";
import { ButtonLink } from "@/features/admin/components/button-link";
import { Suspense } from "react";
import Link from "next/link";
import { adminCopy, formatAdminDate } from "@/content/admin";
import { listProductionLessons, getPipelineContext } from "@/features/admin/data";
import type { ProductionLessonSummary } from "@/features/admin/content-dir";
import { AdminPage } from "@/features/admin/components/admin-page";
import { ScriptBadge } from "@/features/admin/components/script-badge";
import { StateNotice } from "@/features/admin/components/state-notice";
import { LessonGroupTabs } from "@/features/admin/components/lesson-group-tabs";
import { SystemLessonList } from "@/features/admin/components/system-lesson-list";
import { parseGroup, parseStatusFilter } from "@/features/admin/review";

const loading = <div className="h-28 animate-pulse rounded-2xl bg-mist motion-reduce:animate-none" aria-hidden />;
const columns = ["lesson", "cefr", "accents", "script", "updated"] as const;

function LessonTitle({ lesson }: { lesson: ProductionLessonSummary }) {
  return <>
    <Link href={`/admin/lessons/${lesson.slug}`} className="inline-flex min-h-11 items-center font-semibold break-words text-ink hover:text-azure">{lesson.title ?? lesson.slug}</Link>
    <p className="text-sm break-words text-ink-soft">{lesson.slug}</p>
  </>;
}

async function LessonList() {
  const result = await listProductionLessons();
  if (result.kind === "unavailable") return <StateNotice>{adminCopy.localOnly}</StateNotice>;
  if (!result.data.length) return <StateNotice>{adminCopy.emptyProduction}<code className="rounded bg-mist px-1.5 text-sm">{adminCopy.newCommand}</code>{adminCopy.period}</StateNotice>;
  return <>
    <div className="hidden overflow-x-auto rounded-2xl border border-ink/10 md:block">
      <table className="w-full text-left">
        <thead className="bg-mist text-sm text-ink-soft"><tr>{columns.map((column) => <th key={column} scope="col" className="px-4 py-3 font-semibold">{adminCopy.columns[column]}</th>)}</tr></thead>
        <tbody>{result.data.map((lesson) => <tr key={lesson.slug} className="border-t border-ink/10">
          <td className="px-4 py-3 align-middle"><LessonTitle lesson={lesson} /></td>
          <td className="px-4 py-3 align-middle">{lesson.cefr || adminCopy.missing}</td>
          <td className="px-4 py-3 align-middle">{lesson.accents.join(", ") || adminCopy.missing}</td>
          <td className="px-4 py-3 align-middle"><ScriptBadge state={lesson.script} /></td>
          <td className="px-4 py-3 align-middle"><time dateTime={lesson.updatedAt.toISOString()}>{formatAdminDate(lesson.updatedAt)}</time></td>
        </tr>)}</tbody>
      </table>
    </div>
    <ul className="flex flex-col gap-3 md:hidden">{result.data.map((lesson) => <li key={lesson.slug} className="rounded-2xl border border-ink/10 p-4">
      <LessonTitle lesson={lesson} />
      <p className="text-sm text-ink-soft">
        {lesson.cefr || adminCopy.missing}{adminCopy.separator}{lesson.accents.join(", ") || adminCopy.missing}{adminCopy.separator}
        {adminCopy.columns.updated}{" "}<time dateTime={lesson.updatedAt.toISOString()}>{formatAdminDate(lesson.updatedAt)}</time>
      </p>
      <div className="mt-2"><ScriptBadge state={lesson.script} /></div>
    </li>)}</ul>
  </>;
}

async function ListHeading() {
  const { enabled } = await getPipelineContext("/admin/lessons");
  return <div className="flex flex-wrap items-center justify-between gap-4">
    <p className="text-base text-ink-soft">{adminCopy.lessonsDescription}</p>
    {enabled ? <ButtonLink tone="blue" href="/admin/lessons/new"><Plus className="size-5" aria-hidden />{adminCopy.pipeline.create}</ButtonLink>
      : <p className="text-sm text-ink-soft">{adminCopy.pipeline.localOnly}</p>}
  </div>;
}

async function LessonGroups({ searchParams }: Pick<PageProps<"/admin/lessons">, "searchParams">) {
  const query = await searchParams;
  const group = parseGroup(query.group);
  const status = parseStatusFilter(query.status);
  return <>
    <LessonGroupTabs group={group} status={status} />
    {group === "system" ? <>
      <p className="text-base text-ink-soft">{adminCopy.review.description}</p>
      <Suspense key={status ?? "all"} fallback={loading}><SystemLessonList status={status} /></Suspense>
    </> : <>
      <Suspense fallback={loading}><ListHeading /></Suspense>
      <Suspense fallback={loading}><LessonList /></Suspense>
    </>}
  </>;
}

export default function LessonsPage({ searchParams }: PageProps<"/admin/lessons">) {
  return <AdminPage title={adminCopy.lessons} breadcrumb={[{ label: adminCopy.admin, href: "/admin/dashboard" }, { label: adminCopy.lessons }]}>
    <Suspense fallback={loading}><LessonGroups searchParams={searchParams} /></Suspense>
  </AdminPage>;
}
