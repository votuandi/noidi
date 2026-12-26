"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Clock,
  Flame,
  Mic,
  Minus,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { ButtonLink } from "../../../components/button-link";
import { listeningErrorGroupLabels, progressCopy } from "../../../content/progress";
import type { LearnerProgressData } from "../data";
import { WEAK_PHONEME_MIN_ATTEMPTS, type PhonemeWeeklyPoint } from "../metrics";
import { PhonemePracticePanel } from "./phoneme-practice-panel";
import { DailyGoalCard } from "./daily-goal-card";
import { WeeklyCharts } from "./weekly-charts";

function TrendBadge({ delta, unit }: { delta: number | null; unit: string }) {
  if (delta === null) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-mist px-2.5 py-1 text-xs font-medium text-ink-soft">
        <Minus className="size-3.5" aria-hidden />
        {progressCopy.weakPhonemes.noDeltaLabel}
      </span>
    );
  }

  if (delta > 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-good/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-good">
        <TrendingUp className="size-3.5" aria-hidden />+{delta}
        {unit}
      </span>
    );
  }

  if (delta < 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-bad/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-bad">
        <TrendingDown className="size-3.5" aria-hidden />
        {delta}
        {unit}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-mist px-2.5 py-1 text-xs font-semibold tabular-nums text-ink-soft">
      <Minus className="size-3.5" aria-hidden />0{unit}
    </span>
  );
}

function PhonemeSparkline({ points, phoneme }: { points: readonly PhonemeWeeklyPoint[]; phoneme: string }) {
  const width = 76;
  const height = 28;
  const coords = points.map((pt, idx) => {
    const x = points.length > 1 ? 6 + (idx * (width - 12)) / (points.length - 1) : width / 2;
    const y = pt.avgScore !== null ? 4 + (height - 8) * (1 - pt.avgScore / 100) : null;
    return { x, y };
  });

  const valid = coords.filter((c): c is { x: number; y: number } => c.y !== null);
  const path =
    valid.length >= 2
      ? valid.map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ")
      : null;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Xu hướng 4 tuần âm /${phoneme}/`}
      className="h-7 w-20 shrink-0"
    >
      <line
        x1={4}
        y1={height - 4}
        x2={width - 4}
        y2={height - 4}
        stroke="var(--color-ink)"
        strokeOpacity="0.1"
      />
      {path ? (
        <path
          d={path}
          fill="none"
          stroke="var(--color-azure)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
      {valid.map((pt, idx) => (
        <circle key={idx} cx={pt.x} cy={pt.y} r={2.5} fill="var(--color-azure)" />
      ))}
    </svg>
  );
}

export function ProgressDashboard({
  data,
  initialPhoneme = null,
}: {
  data: LearnerProgressData;
  initialPhoneme?: string | null;
}) {
  const { summary, weakPhonemeDetails, listeningErrorDetails, speechThreshold, speechLevelKey } =
    data;

  const validInitial =
    initialPhoneme && weakPhonemeDetails.some((item) => item.phoneme === initialPhoneme)
      ? initialPhoneme
      : null;
  const [selectedPhoneme, setSelectedPhoneme] = useState<string | null>(validInitial);

  if (!summary.hasAnyActivity) {
    return (
      <div className="space-y-8">
        <DailyGoalCard {...summary.overview} />
        <section className="rounded-3xl bg-mist p-6 sm:p-8">
          <h2 className="font-display text-2xl font-bold text-ink">{progressCopy.empty.title}</h2>
          <p className="mt-2 max-w-xl text-base text-ink-soft">{progressCopy.empty.description}</p>
          <div className="mt-6">
            <ButtonLink href="/library" tone="blue">
              {progressCopy.empty.cta}
            </ButtonLink>
          </div>
        </section>
      </div>
    );
  }

  const activeDetail =
    weakPhonemeDetails.find((item) => item.phoneme === selectedPhoneme) ?? null;

  return (
    <div className="space-y-8">
      <DailyGoalCard {...summary.overview} />
      {/* Hàng 1: 4 thẻ tổng quan tuần */}
      <section aria-label={progressCopy.overview.sectionLabel}>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <article className="rounded-3xl bg-mist p-5 sm:p-6">
            <div className="flex items-center gap-2 text-sm font-medium text-ink-soft">
              <Clock className="size-4 text-azure" aria-hidden />
              <span>{progressCopy.overview.minutesThisWeek}</span>
            </div>
            <p className="mt-3 font-display text-3xl font-extrabold tabular-nums text-ink">
              {summary.overview.minutesThisWeek}
              <span className="ml-1 text-base font-semibold text-ink-soft">
                / {summary.overview.weeklyGoalMinutes} phút
              </span>
            </p>
          </article>

          <article className="rounded-3xl bg-mist p-5 sm:p-6">
            <div className="flex items-center gap-2 text-sm font-medium text-ink-soft">
              <Flame className="size-4 text-tangerine" aria-hidden />
              <span>{progressCopy.overview.streak}</span>
            </div>
            <p className="mt-3 font-display text-3xl font-extrabold tabular-nums text-ink">
              {summary.overview.streakDays}
              <span className="ml-1 text-base font-semibold text-ink-soft">
                {progressCopy.overview.streakUnit}
              </span>
            </p>
          </article>

          <article className="rounded-3xl bg-mist p-5 sm:p-6">
            <div className="flex items-center gap-2 text-sm font-medium text-ink-soft">
              <BookOpen className="size-4 text-azure" aria-hidden />
              <span>{progressCopy.overview.lessonsDone}</span>
            </div>
            <p className="mt-3 font-display text-3xl font-extrabold tabular-nums text-ink">
              {summary.overview.lessonsDoneThisWeek}
            </p>
            <p className="mt-1 text-xs text-ink-soft">
              {progressCopy.overview.lessonsTotal(summary.overview.lessonsDoneTotal)}
            </p>
          </article>

          <article className="rounded-3xl bg-mist p-5 sm:p-6">
            <div className="flex items-center gap-2 text-sm font-medium text-ink-soft">
              <Mic className="size-4 text-tangerine" aria-hidden />
              <span>{progressCopy.overview.sentencesShadowed}</span>
            </div>
            <p className="mt-3 font-display text-3xl font-extrabold tabular-nums text-ink">
              {summary.overview.sentencesShadowedThisWeek}
            </p>
            <p className="mt-1 text-xs text-ink-soft">{progressCopy.overview.sentencesUnit}</p>
          </article>
        </div>
      </section>

      {/* Hàng 2: 3 âm yếu nhất + 3 nhóm lỗi nghe hay gặp nhất */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section
          aria-labelledby="weak-phonemes-heading"
          className="rounded-3xl border border-ink/10 bg-white p-5 sm:p-6"
        >
          <h2 id="weak-phonemes-heading" className="font-display text-2xl font-bold text-ink">
            {progressCopy.weakPhonemes.title}
          </h2>
          <p className="mt-1 text-sm text-ink-soft">{progressCopy.weakPhonemes.subtitle}</p>

          {weakPhonemeDetails.length > 0 ? (
            <ul className="mt-4 space-y-3">
              {weakPhonemeDetails.map((item) => {
                const isSelected = selectedPhoneme === item.phoneme;
                return (
                  <li
                    key={item.phoneme}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 transition-colors ${
                      isSelected
                        ? "border-azure bg-mist/60"
                        : "border-ink/10 bg-white hover:border-azure/40"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        lang="en"
                        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-2xl bg-mist font-display text-lg font-extrabold text-azure"
                      >
                        /{item.phoneme}/
                      </span>
                      <div>
                        <p className="font-display text-lg font-bold tabular-nums text-ink">
                          {progressCopy.weakPhonemes.scoreLabel(item.avgScore)}
                          <span className="ml-2 text-sm font-normal text-ink-soft">
                            · {progressCopy.weakPhonemes.attemptsLabel(item.attempts)}
                          </span>
                        </p>
                        <div className="mt-1 flex items-center gap-2">
                          <TrendBadge delta={item.delta4w} unit="đ" />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <PhonemeSparkline points={item.weeklyTrend} phoneme={item.phoneme} />
                      <button
                        type="button"
                        aria-expanded={isSelected}
                        onClick={() =>
                          setSelectedPhoneme((prev) =>
                            prev === item.phoneme ? null : item.phoneme,
                          )
                        }
                        className={
                          isSelected
                            ? "inline-flex min-h-11 items-center rounded-full bg-azure px-4 text-sm font-semibold text-white transition-colors"
                            : "inline-flex min-h-11 items-center rounded-full bg-tangerine px-4 text-sm font-semibold text-ink transition-colors hover:bg-sun"
                        }
                      >
                        {isSelected
                          ? progressCopy.weakPhonemes.practicingButton
                          : progressCopy.weakPhonemes.practiceButton}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="mt-4 rounded-2xl bg-mist p-4">
              <p className="font-semibold text-ink">{progressCopy.weakPhonemes.emptyTitle}</p>
              <p className="mt-1 text-sm text-ink-soft">
                {progressCopy.weakPhonemes.emptyDescription}
              </p>
              {summary.nearThresholdPhoneme ? (
                <p className="mt-2 text-sm font-semibold text-azure">
                  {progressCopy.weakPhonemes.nearThreshold(
                    summary.nearThresholdPhoneme.phoneme,
                    summary.nearThresholdPhoneme.attempts,
                    WEAK_PHONEME_MIN_ATTEMPTS,
                  )}
                </p>
              ) : null}
            </div>
          )}
        </section>

        <section
          aria-labelledby="listening-errors-heading"
          className="rounded-3xl border border-ink/10 bg-white p-5 sm:p-6"
        >
          <h2 id="listening-errors-heading" className="font-display text-2xl font-bold text-ink">
            {progressCopy.listeningErrors.title}
          </h2>
          <p className="mt-1 text-sm text-ink-soft">{progressCopy.listeningErrors.subtitle}</p>

          {listeningErrorDetails.length > 0 ? (
            <ul className="mt-4 space-y-3">
              {listeningErrorDetails.map((item) => (
                <li
                  key={item.group}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-white p-4 transition-colors hover:border-azure/40"
                >
                  <div>
                    <p className="font-display text-lg font-bold text-ink">
                      {listeningErrorGroupLabels[item.group]}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
                      <span className="tabular-nums">
                        {progressCopy.listeningErrors.errorsCount(item.totalErrors)}
                      </span>
                      {item.accuracyRate !== null ? (
                        <span className="tabular-nums">
                          · {progressCopy.listeningErrors.accuracyLabel(item.accuracyRate)}
                        </span>
                      ) : null}
                      {item.delta4w !== null ? <TrendBadge delta={item.delta4w} unit="%" /> : null}
                    </div>
                  </div>

                  {item.suggestedLesson ? (
                    <ButtonLink
                      href={`/lesson/${item.suggestedLesson.slug}/learn`}
                      tone="mist"
                      className="min-h-11 px-4 text-sm"
                    >
                      {progressCopy.listeningErrors.practiceLessonCta}
                      <ArrowUpRight className="size-4" aria-hidden />
                    </ButtonLink>
                  ) : (
                    <ButtonLink
                      href="/library"
                      tone="mist"
                      className="min-h-11 px-4 text-sm"
                    >
                      {progressCopy.listeningErrors.openLibraryCta}
                    </ButtonLink>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4 rounded-2xl bg-mist p-4">
              <p className="font-semibold text-ink">{progressCopy.listeningErrors.emptyTitle}</p>
              <p className="mt-1 text-sm text-ink-soft">
                {progressCopy.listeningErrors.emptyDescription}
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Ngăn luyện âm mở rộng toàn chiều rộng ngay bên dưới khối 2 cột */}
      <PhonemePracticePanel
        detail={activeDetail}
        threshold={speechThreshold}
        levelKey={speechLevelKey}
        onClose={() => setSelectedPhoneme(null)}
      />

      {/* Hàng 3: 4 biểu đồ theo tuần */}
      <WeeklyCharts weeks={summary.weeks} />
    </div>
  );
}
