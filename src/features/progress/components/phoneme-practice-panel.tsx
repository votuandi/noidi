"use client";

import { ArrowUpRight, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ButtonLink } from "../../../components/button-link";
import { progressCopy } from "../../../content/progress";
import type { LevelThreshold, ThresholdLevelKey } from "../../../lib/scoring/thresholds";
import { ErrorRuleTips } from "../../scoring/components/error-rule-tips";
import type { WeakPhonemeDetail } from "../data";

export function PhonemePracticePanel({
  detail,
  threshold,
  levelKey,
  onClose,
}: {
  detail: WeakPhonemeDetail | null;
  threshold: LevelThreshold;
  levelKey: ThresholdLevelKey;
  onClose: () => void;
}) {
  const reducedMotion = useReducedMotion();

  return (
    <AnimatePresence mode="wait">
      {detail ? (
        <motion.section
          key={detail.phoneme}
          aria-label={`${progressCopy.practicePanel.titlePrefix} /${detail.phoneme}/`}
          initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: reducedMotion ? 0 : 8 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="rounded-3xl border border-azure/25 bg-mist/60 p-5 sm:p-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-display text-2xl font-bold text-ink">
                {progressCopy.practicePanel.titlePrefix}{" "}
                <span lang="en" className="text-azure">
                  /{detail.phoneme}/
                </span>
              </h3>
              <p className="mt-1 text-sm text-ink-soft">
                {progressCopy.weakPhonemes.scoreLabel(detail.avgScore)} ·{" "}
                {progressCopy.weakPhonemes.attemptsLabel(detail.attempts)}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={progressCopy.practicePanel.closeAria}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-ink/10 bg-white text-ink-soft transition-colors hover:border-azure/40 hover:text-ink"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>

          <div className="mt-5">
            {detail.rules.length > 0 ? (
              <ErrorRuleTips
                rules={detail.rules}
                threshold={threshold}
                levelKey={levelKey}
                initialOpenRuleId={detail.rules[0]?.ruleId ?? null}
              />
            ) : (
              <p className="rounded-2xl border border-ink/10 bg-white p-4 text-sm text-ink-soft">
                {progressCopy.practicePanel.noRuleNotice}
              </p>
            )}
          </div>

          <div className="mt-6">
            <h4 className="font-display text-lg font-bold text-ink">
              {progressCopy.practicePanel.sentencesTitle}
            </h4>
            {detail.sentences.length > 0 ? (
              <ul className="mt-3 space-y-3">
                {detail.sentences.map((sentence) => (
                  <li
                    key={`${sentence.lessonSlug}:${sentence.segmentId}`}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-ink/10 bg-white p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <p lang="en" className="text-base font-semibold text-ink">
                        {sentence.text}
                      </p>
                      {sentence.vi ? (
                        <p className="mt-1 text-sm text-ink-soft">{sentence.vi}</p>
                      ) : null}
                      <p className="mt-1.5 text-xs text-ink-soft">
                        <span>{sentence.lessonTitle}</span>
                        {sentence.lastScore !== null ? (
                          <span>
                            {" · "}
                            {progressCopy.practicePanel.lastScoreLabel(sentence.lastScore)}
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <div className="shrink-0">
                      <ButtonLink
                        href={`/lesson/${sentence.lessonSlug}/learn`}
                        tone="mist"
                        className="min-h-11 px-4 text-sm"
                      >
                        {progressCopy.practicePanel.openLessonCta}
                        <ArrowUpRight className="size-4" aria-hidden />
                      </ButtonLink>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-soft">
                {progressCopy.practicePanel.sentencesEmpty}
              </p>
            )}
          </div>
        </motion.section>
      ) : null}
    </AnimatePresence>
  );
}
