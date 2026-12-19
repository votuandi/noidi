import Link from "next/link";
import { adminCopy, formatAdminDate } from "@/content/admin";
import { listSystemLessons, type SystemLessonSummary } from "../data";
import { formatDurationMs, type LessonStatus } from "../review";
import { ButtonLink } from "./button-link";
import { LessonStatusBadge } from "./lesson-status-badge";
import { StateNotice } from "./state-notice";

const columns = ["lesson", "cefr", "accent", "duration", "status", "avgScore", "version", "updated"] as const;
function LessonTitle({ lesson }: { lesson: SystemLessonSummary }) {
  return <>
    <Link href={`/admin/lessons/system/${lesson.slug}`} className="inline-flex min-h-11 items-center font-semibold break-words text-ink hover:text-azure">{lesson.title}</Link>
    <p className="text-sm break-words text-ink-soft">{lesson.slug}</p>
  </>;
}

export async function SystemLessonList({ status }: { status: LessonStatus | null }) {
  const result = await listSystemLessons(status);
  if (result.kind === "error") return <StateNotice tone="error" action={<ButtonLink tone="mist" href="/admin/lessons?group=system">{adminCopy.reload}</ButtonLink>}>{adminCopy.databaseError}</StateNotice>;
  if (!result.data.length) return <StateNotice>{status ? adminCopy.review.emptyFiltered : adminCopy.emptySystem}</StateNotice>;
  return <>
    <div className="hidden overflow-x-auto rounded-2xl border border-ink/10 md:block">
      <table className="w-full text-left">
        <thead className="bg-mist text-sm text-ink-soft"><tr>{columns.map((column) => <th key={column} scope="col" className="px-4 py-3 font-semibold">{adminCopy.review.columns[column]}</th>)}</tr></thead>
        <tbody>{result.data.map((lesson) => <tr key={lesson.id} className="border-t border-ink/10">
          <td className="px-4 py-3 align-middle"><LessonTitle lesson={lesson} /></td>
          <td className="px-4 py-3 align-middle">{lesson.cefr}</td>
          <td className="px-4 py-3 align-middle">{lesson.accent}</td>
          <td className="px-4 py-3 align-middle">{formatDurationMs(lesson.duration_ms)}</td>
          <td className="px-4 py-3 align-middle"><LessonStatusBadge status={lesson.status} /></td>
          <td className="px-4 py-3 align-middle text-sm tabular-nums text-ink">
            {lesson.avgScore !== null && lesson.learnerCount > 0
              ? adminCopy.review.listeningStats.scoreWithLearners(lesson.avgScore, lesson.learnerCount)
              : "—"}
          </td>
          <td className="px-4 py-3 align-middle">{adminCopy.review.version(lesson.version)}</td>
          <td className="px-4 py-3 align-middle"><time dateTime={lesson.updated_at}>{formatAdminDate(lesson.updated_at)}</time></td>
        </tr>)}</tbody>
      </table>
    </div>
    <ul className="flex flex-col gap-3 md:hidden">{result.data.map((lesson) => <li key={lesson.id} className="rounded-2xl border border-ink/10 p-4">
      <LessonTitle lesson={lesson} />
      <p className="text-sm text-ink-soft">{[lesson.cefr, lesson.accent, formatDurationMs(lesson.duration_ms), adminCopy.review.version(lesson.version)].join(adminCopy.separator)}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <LessonStatusBadge status={lesson.status} />
        {lesson.avgScore !== null && lesson.learnerCount > 0 ? (
          <span className="text-xs font-medium text-ink-soft tabular-nums">
            {adminCopy.review.columns.avgScore}: {adminCopy.review.listeningStats.scoreWithLearners(lesson.avgScore, lesson.learnerCount)}
          </span>
        ) : null}
      </div>
    </li>)}</ul>
  </>;
}
