import Link from "next/link";
import { Circle, CircleCheck, CirclePlay, Mic } from "lucide-react";
import { accentLabel, libraryCopy, topicLabel } from "../../../content/library";
import type { LibraryLesson } from "../data";
import { formatDuration } from "../filters";

export function LessonCard({ lesson }: { lesson: LibraryLesson }) {
  const state = lesson.state;
  const Icon = state.kind === "done" ? CircleCheck : state.kind === "in-progress" ? CirclePlay : Circle;
  const label = state.kind === "done" ? libraryCopy.states.done : state.kind === "in-progress" ? libraryCopy.states.inProgress : libraryCopy.states.new;
  return <li><Link href={`/lesson/${lesson.slug}`} className="flex h-full flex-col gap-3 rounded-3xl border border-ink/10 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-azure/40 hover:shadow active:scale-[0.99] motion-reduce:transform-none motion-reduce:transition-none motion-reduce:hover:translate-y-0">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className={`flex items-center gap-2 text-sm font-semibold ${state.kind === "done" ? "text-good" : state.kind === "in-progress" ? "text-azure" : "text-ink-soft"}`}>
        <Icon className="size-4 shrink-0" aria-hidden />{label}{state.kind === "done" && state.score !== null ? ` · ${libraryCopy.states.score(state.score)}` : null}
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        {lesson.source === "original-recorded" ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-azure/30 bg-azure/10 px-2.5 py-1 text-xs font-semibold text-azure">
            <Mic className="size-3.5 shrink-0" aria-hidden />
            {libraryCopy.realVoice}
          </span>
        ) : null}
        <span className="rounded-full bg-mist px-3 py-1 text-xs font-semibold text-ink">{topicLabel(lesson.topic)}</span>
      </div>
    </div>
    <h2 className="font-display text-xl font-bold leading-snug text-ink">{lesson.title}</h2>
    {lesson.situation !== null ? <p className="line-clamp-2 text-base text-ink-soft">{lesson.situation}</p> : null}
    <p className="mt-auto text-sm text-ink-soft"><span className="font-semibold text-ink">{lesson.cefr}</span> · {accentLabel(lesson.accent)} · {formatDuration(lesson.durationMs)} · {libraryCopy.wpm(lesson.wpm)}</p>
  </Link></li>;
}
