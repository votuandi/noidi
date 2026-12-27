import {
  ArrowRight,
  BookOpen,
  CircleAlert,
  CircleCheck,
  Clock,
  LibraryBig,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { ButtonLink } from "../../../components/button-link";
import { accentLabel, libraryCopy, topicLabel } from "../../../content/library";
import { placementCopy } from "../../../content/placement";
import { todayCopy } from "../../../content/today";
import type { TodayPageData } from "../data";
import { computeGoalProgressPercent } from "../stats";

function formatDurationMinutes(durationMs: number): string {
  const mins = Math.max(1, Math.round(durationMs / 60_000));
  return `${mins} ${todayCopy.goal.minutesUnit}`;
}

function ScoreBadge({ score }: { score: number }) {
  if (score >= 80) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-good/30 bg-white px-3 py-1 text-sm font-semibold tabular-nums text-good">
        <CircleCheck className="size-4 shrink-0" aria-hidden />
        <span>
          {score}
          {todayCopy.lowestSentences.scoreSuffix}
        </span>
      </span>
    );
  }
  if (score >= 60) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-warn/30 bg-white px-3 py-1 text-sm font-semibold tabular-nums text-warn">
        <TriangleAlert className="size-4 shrink-0" aria-hidden />
        <span>
          {score}
          {todayCopy.lowestSentences.scoreSuffix}
        </span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-bad/30 bg-white px-3 py-1 text-sm font-semibold tabular-nums text-bad">
      <CircleAlert className="size-4 shrink-0" aria-hidden />
      <span>
        {score}
        {todayCopy.lowestSentences.scoreSuffix}
      </span>
    </span>
  );
}

export function TodayDashboard({ data }: { data: TodayPageData }) {
  const {
    recommendation,
    lowestSentences,
    dueVocabCount,
    todayMinutes,
    dailyGoalMinutes,
    onboardingCompleted,
  } = data;

  const goalPercent = computeGoalProgressPercent(todayMinutes, dailyGoalMinutes);
  const goalReached = todayMinutes >= dailyGoalMinutes;
  const remainingMinutes = Math.max(0, dailyGoalMinutes - todayMinutes);
  const primary = recommendation.primary;

  return (
    <div className="flex flex-col gap-8">
      {!onboardingCompleted ? (
        <section className="flex flex-col gap-4 rounded-3xl border border-azure/20 bg-mist p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <h2 className="font-display text-xl font-bold text-ink">
              {placementCopy.libraryInvite.title}
            </h2>
            <p className="mt-1 text-sm text-ink-soft">
              {placementCopy.libraryInvite.body}
            </p>
          </div>
          <div className="shrink-0">
            <ButtonLink tone="blue" href="/onboarding" className="min-h-11 w-full sm:w-auto">
              {placementCopy.libraryInvite.cta}
            </ButtonLink>
          </div>
        </section>
      ) : null}

      <section
        aria-label={todayCopy.summaryAriaLabel}
        className="grid gap-4 md:grid-cols-2"
      >
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-ink/10 bg-white p-5">
          <div>
            <p className="text-sm font-semibold text-ink-soft">
              {todayCopy.goal.label}
            </p>
            <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-ink">
              {todayMinutes} / {dailyGoalMinutes} {todayCopy.goal.minutesUnit}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <div
              role="progressbar"
              aria-valuenow={Math.min(todayMinutes, dailyGoalMinutes)}
              aria-valuemin={0}
              aria-valuemax={dailyGoalMinutes}
              aria-label={todayCopy.goal.ariaLabel}
              className="h-2.5 w-full overflow-hidden rounded-full bg-mist"
            >
              <div
                className={`h-full rounded-full transition-all duration-300 motion-reduce:transition-none ${
                  goalReached ? "bg-good" : "bg-azure"
                }`}
                style={{ width: `${goalPercent}%` }}
              />
            </div>

            {goalReached ? (
              <p className="flex items-center gap-1.5 text-sm font-semibold text-good">
                <CircleCheck className="size-4 shrink-0" aria-hidden />
                <span>{todayCopy.goal.reached}</span>
              </p>
            ) : (
              <p className="text-sm text-ink-soft">
                {todayCopy.goal.remaining(remainingMinutes)}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-ink/10 bg-white p-5">
          <div>
            <p className="text-sm font-semibold text-ink-soft">
              {todayCopy.vocab.label}
            </p>
            <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-ink">
              {dueVocabCount > 0
                ? todayCopy.vocab.dueCount(dueVocabCount)
                : todayCopy.vocab.zeroCount}
            </p>
            {dueVocabCount === 0 ? (
              <p className="mt-1 text-sm text-ink-soft">
                {todayCopy.vocab.allDone}
              </p>
            ) : null}
          </div>

          <div className="flex items-center">
            {dueVocabCount > 0 ? (
              <ButtonLink
                tone="blue"
                href="/vocab"
                className="min-h-11 w-full sm:w-auto"
              >
                <span>{todayCopy.vocab.reviewNow}</span>
                <ArrowRight className="size-4" aria-hidden />
              </ButtonLink>
            ) : (
              <ButtonLink
                tone="mist"
                href="/vocab"
                className="min-h-11 w-full sm:w-auto"
              >
                <BookOpen className="size-4" aria-hidden />
                <span>{todayCopy.vocab.openVocab}</span>
              </ButtonLink>
            )}
          </div>
        </div>
      </section>

      {primary ? (
        <section
          aria-label={todayCopy.primary.sectionLabel}
          className="rounded-3xl border border-azure/20 bg-mist p-6 sm:p-8"
        >
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-azure">
                  <Sparkles className="size-3.5 shrink-0" aria-hidden />
                  <span>{todayCopy.primary.badges[primary.reason]}</span>
                </span>
                <span className="rounded-full border border-ink/10 bg-white px-3 py-1 text-xs font-medium text-ink-soft">
                  {topicLabel(primary.lesson.topic)}
                </span>
              </div>

              <h2 className="mt-4 font-display text-2xl font-bold text-ink sm:text-3xl">
                {primary.lesson.title}
              </h2>

              {primary.lesson.situation ? (
                <p className="mt-2 max-w-2xl text-base leading-relaxed text-ink-soft">
                  {primary.lesson.situation}
                </p>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
                <span className="rounded-full bg-white px-3 py-1 font-semibold text-ink">
                  {primary.lesson.cefr}
                </span>
                <span className="rounded-full bg-white px-3 py-1">
                  {libraryCopy.accentChip(accentLabel(primary.lesson.accent))}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 tabular-nums">
                  <Clock className="size-3.5 shrink-0" aria-hidden />
                  <span>{formatDurationMinutes(primary.lesson.durationMs)}</span>
                </span>
                <span className="rounded-full bg-white px-3 py-1 tabular-nums">
                  {libraryCopy.wpm(primary.lesson.wpm)}
                </span>
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-stretch gap-3 sm:items-end">
              <ButtonLink
                tone={primary.action === "continue" ? "orange" : "blue"}
                href={`/lesson/${primary.lesson.slug}/learn?from=today`}
                className="min-h-13 w-full sm:w-auto"
              >
                <span>{todayCopy.primary.cta[primary.action]}</span>
                <ArrowRight className="size-5" aria-hidden />
              </ButtonLink>
              <a
                href={`/lesson/${primary.lesson.slug}?from=today`}
                className="inline-flex min-h-11 items-center justify-center rounded-full px-3 text-sm font-medium text-ink-soft underline-offset-4 hover:text-ink hover:underline"
              >
                {todayCopy.primary.viewOverview}
              </a>
            </div>
          </div>
        </section>
      ) : (
        <section className="flex flex-col items-start gap-4 rounded-3xl bg-mist p-6 sm:p-8">
          <LibraryBig className="size-10 text-azure" aria-hidden />
          <h2 className="font-display text-2xl font-bold text-ink">
            {todayCopy.empty.title}
          </h2>
          <p className="text-base text-ink-soft">{todayCopy.empty.body}</p>
          <ButtonLink tone="blue" href="/library" className="min-h-11">
            {todayCopy.empty.cta}
          </ButtonLink>
        </section>
      )}

      {recommendation.alternatives.length > 0 ? (
        <section className="flex flex-col gap-4">
          <h2 className="font-display text-2xl font-bold text-ink">
            {todayCopy.alternatives.heading}
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {recommendation.alternatives.map(({ lesson, action }) => (
              <article
                key={lesson.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-ink/10 bg-white p-5"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                    {action === "continue" ? (
                      <span className="rounded-full border border-azure/20 bg-mist px-2.5 py-1 font-semibold text-azure">
                        {todayCopy.alternatives.inProgressBadge}
                      </span>
                    ) : null}
                    <span className="rounded-full bg-mist px-2.5 py-1 font-medium text-ink">
                      {topicLabel(lesson.topic)}
                    </span>
                    <span className="rounded-full bg-mist px-2.5 py-1 font-semibold text-ink">
                      {lesson.cefr}
                    </span>
                    <span className="rounded-full bg-mist px-2.5 py-1">
                      {libraryCopy.accentChip(accentLabel(lesson.accent))}
                    </span>
                    <span className="rounded-full bg-mist px-2.5 py-1 tabular-nums">
                      {formatDurationMinutes(lesson.durationMs)}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-xl font-bold text-ink">
                    {lesson.title}
                  </h3>
                  {lesson.situation ? (
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                      {lesson.situation}
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center justify-between gap-3">
                  <ButtonLink
                    tone="mist"
                    href={`/lesson/${lesson.slug}/learn?from=today`}
                    className="min-h-11 w-full sm:w-auto"
                  >
                    <span>{todayCopy.alternatives.cta[action]}</span>
                    <ArrowRight className="size-4" aria-hidden />
                  </ButtonLink>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {lowestSentences.length > 0 ? (
        <section className="flex flex-col gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-ink">
              {todayCopy.lowestSentences.heading}
            </h2>
            <p className="mt-1 text-sm text-ink-soft">
              {todayCopy.lowestSentences.subtitle}
            </p>
          </div>

          <ul className="divide-y divide-ink/10 rounded-2xl border border-ink/10 bg-white">
            {lowestSentences.map((item) => (
              <li
                key={`${item.lessonSlug}:${item.segmentId}`}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
              >
                <div className="min-w-0 flex-1">
                  <p lang="en" className="text-base font-medium text-ink">
                    &ldquo;{item.text}&rdquo;
                  </p>
                  <p className="mt-1 text-sm text-ink-soft">
                    {item.lessonTitle}
                  </p>
                </div>

                <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                  <ScoreBadge score={item.score} />
                  <ButtonLink
                    tone="mist"
                    href={`/lesson/${item.lessonSlug}/learn?step=shadowing&from=today`}
                    className="min-h-11 shrink-0"
                  >
                    {todayCopy.lowestSentences.cta}
                  </ButtonLink>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
