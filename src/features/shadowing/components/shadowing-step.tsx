"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CircleCheck, Lock, Play, Square } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { privacyCopy } from "../../../content/privacy";
import { shadowingCopy as copy } from "../../../content/shadowing";
import { testsCopy } from "../../../content/tests";
import { StateNotice } from "../../admin/components/state-notice";
import type { PlayerLesson } from "../../player/controls";
import type { MissedSentenceView } from "../../tests/results";
import { useClipPlayer } from "../../vocab/use-clip-player";
import type { RetentionDays } from "../../../lib/privacy/retention";
import type { CefrLevel, SpeechColorThresholds } from "../../../lib/scoring/thresholds";
import type { SavedRecordingPair, ShadowFullHistory } from "../../../lib/scoring/types";
import { buildPracticePlan } from "../chunks";
import { SHADOW_MODES, modeAvailability } from "../mic-check";
import { canAccessShadowBlind } from "../passages";
import { buildRepeatQueue } from "../queue";
import { useMicCheck } from "../use-mic-check";
import { MicCheckPanel } from "./mic-check-panel";
import { RecordingConsentCard } from "./recording-consent-card";
import { RepeatSession } from "./repeat-session";
import { ShadowFullSession } from "./shadow-full-session";
import { ShadowTextSession } from "./shadow-text-session";

export function ShadowingStep({
  lesson,
  version = null,
  mode = "learner",
  shadowSegmentIds = [],
  shadowPassages = null,
  prioritySegments = [],
  audioUrl = null,
  learnerLevel = null,
  speechThresholds,
  initialPreviousScores,
  initialSavedRecordings,
  initialHasPassedShadowText = false,
  shadowBlindRequirePass = true,
  initialShadowFullHistory = null,
  recordingRetentionDays = 30,
  needsRecordingConsent = false,
  onRecordingConsentSaved,
}: {
  lesson?: PlayerLesson;
  version?: number | null;
  mode?: "learner" | "preview";
  shadowSegmentIds?: string[];
  shadowPassages?: string[][] | null;
  prioritySegments?: MissedSentenceView[];
  audioUrl?: string | null;
  learnerLevel?: CefrLevel | null;
  speechThresholds?: SpeechColorThresholds;
  initialPreviousScores?: Record<string, number>;
  initialSavedRecordings?: Record<string, SavedRecordingPair>;
  initialHasPassedShadowText?: boolean;
  shadowBlindRequirePass?: boolean;
  initialShadowFullHistory?: ShadowFullHistory | null;
  recordingRetentionDays?: RetentionDays;
  needsRecordingConsent?: boolean;
  onRecordingConsentSaved?: () => void;
}) {
  const { phase, result, level, start } = useMicCheck();
  const availability = modeAvailability(phase === "done" ? result : null);
  const locked = SHADOW_MODES.some((m) => availability[m].locked);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const clip = useClipPlayer(audioRef);
  const prioritized = prioritySegments.slice(0, 5);
  const [activeMode, setActiveMode] = useState<
    "none" | "repeat" | "shadowText" | "shadowBlind" | "shadowFull"
  >("none");
  const [hasPassedShadowText, setHasPassedShadowText] = useState(initialHasPassedShadowText);
  const [shadowFullHistory, setShadowFullHistory] = useState<ShadowFullHistory | null>(
    initialShadowFullHistory,
  );

  const [consentSaved, setConsentSaved] = useState(false);
  const [consentNudge, setConsentNudge] = useState(false);
  const consentHeadingRef = useRef<HTMLHeadingElement>(null);
  const needsConsent = mode === "learner" && needsRecordingConsent && !consentSaved;

  /** Chưa chọn thời hạn lưu bản ghi thì đưa người học tới hộp chọn thay vì bắt đầu ghi. */
  const startMode = (next: "repeat" | "shadowText" | "shadowBlind" | "shadowFull") => {
    if (needsConsent) {
      setConsentNudge(true);
      consentHeadingRef.current?.focus();
      return;
    }
    clip.stop();
    setActiveMode(next);
  };

  const effectiveAudioUrl = audioUrl ?? lesson?.audioUrl ?? null;
  const repeatItems = useMemo(() => {
    if (!lesson || lesson.segments.length === 0) return [];
    const queue = buildRepeatQueue(
      lesson.segments,
      prioritySegments.map((s) => s.segmentId),
      shadowSegmentIds,
    );
    return buildPracticePlan(queue);
  }, [lesson, prioritySegments, shadowSegmentIds]);

  const hasLessonMedia = Boolean(lesson && lesson.segments.length > 0 && effectiveAudioUrl !== null);
  const canStartRepeat = repeatItems.length > 0 && effectiveAudioUrl !== null;
  const canStartShadowText = hasLessonMedia && !availability.shadowText.locked;
  const shadowBlindAccess = canAccessShadowBlind({
    speakerLocked: availability.shadowBlind.locked,
    mode,
    requirePass: shadowBlindRequirePass,
    hasPassedShadowText,
  });
  const canStartShadowBlind = hasLessonMedia && shadowBlindAccess.allowed;
  const canStartShadowFull = hasLessonMedia && !availability.shadowFull.locked;
  const micCheckedGood = phase === "done" && result?.label === "good";

  return (
    <section
      aria-labelledby="shadowing-heading"
      className="flex flex-col gap-6 rounded-3xl bg-mist p-5 sm:p-8"
    >
      {activeMode === "none" && effectiveAudioUrl && prioritized.length > 0 ? (
        <audio ref={audioRef} src={effectiveAudioUrl} preload="metadata" className="hidden" />
      ) : null}

      <h2 id="shadowing-heading" tabIndex={-1} className="font-display text-2xl font-bold text-ink">
        {copy.heading}
      </h2>

      {activeMode === "repeat" && lesson ? (
        <RepeatSession
          lessonSlug={lesson.slug}
          version={version}
          mode={mode}
          audioUrl={effectiveAudioUrl}
          items={repeatItems}
          initialNoiseDb={phase === "done" && result ? result.noiseDb : null}
          learnerLevel={learnerLevel}
          speechThresholds={speechThresholds}
          initialPreviousScores={initialPreviousScores}
          initialSavedRecordings={initialSavedRecordings}
          onExit={() => setActiveMode("none")}
        />
      ) : activeMode === "shadowText" && lesson ? (
        <ShadowTextSession
          lesson={lesson}
          version={version}
          mode={mode}
          variant="text"
          audioUrl={effectiveAudioUrl}
          shadowPassages={shadowPassages}
          speakerLocked={availability.shadowText.locked}
          micCheckedGood={micCheckedGood}
          learnerLevel={learnerLevel}
          speechThresholds={speechThresholds}
          onPassedShadowText={() => setHasPassedShadowText(true)}
          onExit={() => setActiveMode("none")}
          onRecheckMic={() => {
            setActiveMode("none");
            void start();
          }}
        />
      ) : activeMode === "shadowBlind" && lesson ? (
        <ShadowTextSession
          lesson={lesson}
          version={version}
          mode={mode}
          variant="blind"
          audioUrl={effectiveAudioUrl}
          shadowPassages={shadowPassages}
          speakerLocked={availability.shadowBlind.locked}
          micCheckedGood={micCheckedGood}
          learnerLevel={learnerLevel}
          speechThresholds={speechThresholds}
          onExit={() => setActiveMode("none")}
          onRecheckMic={() => {
            setActiveMode("none");
            void start();
          }}
        />
      ) : activeMode === "shadowFull" && lesson ? (
        <ShadowFullSession
          lesson={lesson}
          version={version}
          mode={mode}
          audioUrl={effectiveAudioUrl}
          speakerLocked={availability.shadowFull.locked}
          micCheckedGood={micCheckedGood}
          learnerLevel={learnerLevel}
          speechThresholds={speechThresholds}
          initialHistory={shadowFullHistory}
          onHistoryChange={setShadowFullHistory}
          onExit={() => setActiveMode("none")}
          onRecheckMic={() => {
            setActiveMode("none");
            void start();
          }}
        />
      ) : (
        <>
          {prioritized.length > 0 ? (
            <div className="flex flex-col gap-4 rounded-2xl border border-azure/20 bg-white p-4 sm:p-5">
              <div className="flex flex-col gap-1">
                <h3 className="font-display text-lg font-bold text-ink">
                  {testsCopy.result.shadowPriorityHeading}
                </h3>
                <p className="text-sm text-ink-soft">{testsCopy.result.shadowPrioritySub}</p>
              </div>
              {clip.error ? <StateNotice tone="error">{testsCopy.audioError}</StateNotice> : null}
              <ol className="flex flex-col gap-3">
                {prioritized.map((segment) => {
                  const key = `shadow-priority-${segment.segmentId}`;
                  const isPlaying = clip.playing === key;
                  return (
                    <li
                      key={segment.segmentId}
                      className="flex flex-col gap-2 rounded-2xl border border-ink/10 bg-mist/50 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink-soft">{segment.speaker}</span>
                        <span className="rounded-full bg-azure/10 px-3 py-1 text-xs font-semibold text-azure">
                          {testsCopy.result.priorityBadge}
                        </span>
                      </div>
                      <p lang="en" className="text-base leading-relaxed text-ink">
                        “{segment.text}”
                      </p>
                      {effectiveAudioUrl ? (
                        <div>
                          <button
                            type="button"
                            aria-pressed={isPlaying}
                            onClick={() =>
                              clip.play(key, { startMs: segment.startMs, endMs: segment.endMs })
                            }
                            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ink/15 bg-white px-4 py-2 text-sm font-semibold text-ink transition-transform hover:bg-mist active:scale-[0.98] motion-reduce:transform-none"
                          >
                            {isPlaying ? (
                              <Square aria-hidden className="size-4 text-azure" />
                            ) : (
                              <Play aria-hidden className="size-4 text-azure" />
                            )}
                            {isPlaying ? testsCopy.result.stopReplay : testsCopy.result.replay}
                          </button>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : null}

          {needsConsent ? (
            <RecordingConsentCard
              initialRetentionDays={recordingRetentionDays}
              nudge={consentNudge}
              headingRef={consentHeadingRef}
              onSaved={() => {
                setConsentSaved(true);
                onRecordingConsentSaved?.();
              }}
            />
          ) : null}
          {consentSaved ? (
            <p role="status" className="flex items-center gap-2 text-sm font-medium text-good">
              <CircleCheck aria-hidden className="size-4 shrink-0" />
              {privacyCopy.consent.saved}
            </p>
          ) : null}
          <MicCheckPanel phase={phase} result={result} level={level} onStart={start} />
          <h3 className="text-lg font-semibold text-ink">{copy.modesTitle}</h3>
          {locked ? <p className="text-sm text-ink-soft">{copy.lockedNote}</p> : null}
          <ul className="grid gap-3 sm:grid-cols-2">
            {SHADOW_MODES.map((shadowMode) => (
              <li
                key={shadowMode}
                className="flex flex-col gap-2 rounded-2xl border border-ink/10 bg-white p-4"
              >
                <p className="font-semibold text-ink">{copy.modes[shadowMode].title}</p>
                <p className="text-sm text-ink-soft">{copy.modes[shadowMode].description}</p>

                {shadowMode === "shadowFull" && shadowFullHistory ? (
                  <p className="text-xs text-ink-soft tabular-nums">
                    {copy.shadowFull.historyHint(
                      shadowFullHistory.firstScore,
                      shadowFullHistory.bestScore,
                      shadowFullHistory.attemptCount,
                    )}
                  </p>
                ) : null}

                {shadowMode === "repeat" ? (
                  <div className="mt-auto pt-1">
                    <Button
                      tone="blue"
                      disabled={!canStartRepeat}
                      onClick={() => startMode("repeat")}
                    >
                      {copy.repeat.start}
                    </Button>
                  </div>
                ) : shadowMode === "shadowText" && !availability.shadowText.locked ? (
                  <div className="mt-auto pt-1">
                    <Button
                      tone="blue"
                      disabled={!canStartShadowText}
                      onClick={() => startMode("shadowText")}
                    >
                      {copy.shadowText.start}
                    </Button>
                  </div>
                ) : shadowMode === "shadowBlind" ? (
                  shadowBlindAccess.reason === "speaker" ? (
                    <span className="mt-auto inline-flex items-center gap-1 self-start rounded-full bg-bad/10 px-3 py-1 text-xs font-semibold text-ink">
                      <Lock aria-hidden className="size-3.5 text-bad" />
                      {copy.locked}
                    </span>
                  ) : shadowBlindAccess.reason === "need_shadow_text" ? (
                    <div className="mt-auto flex flex-col items-start gap-1 pt-1">
                      <span className="inline-flex items-center gap-1 rounded-full bg-warn/15 px-3 py-1 text-xs font-semibold text-ink">
                        <Lock aria-hidden className="size-3.5 text-warn" />
                        {copy.shadowBlind.lockedNeedPass}
                      </span>
                      <Link
                        href="/settings"
                        className="inline-flex min-h-11 items-center text-xs font-semibold text-azure underline-offset-2 hover:underline"
                      >
                        {copy.shadowBlind.unlockSettingsLink}
                      </Link>
                    </div>
                  ) : (
                    <div className="mt-auto pt-1">
                      <Button
                        tone="blue"
                        disabled={!canStartShadowBlind}
                        onClick={() => startMode("shadowBlind")}
                      >
                        {copy.shadowText.start}
                      </Button>
                    </div>
                  )
                ) : shadowMode === "shadowFull" && !availability.shadowFull.locked ? (
                  <div className="mt-auto pt-1">
                    <Button
                      tone="blue"
                      disabled={!canStartShadowFull}
                      onClick={() => startMode("shadowFull")}
                    >
                      {copy.shadowText.start}
                    </Button>
                  </div>
                ) : (
                  <span className="mt-auto inline-flex items-center gap-1 self-start rounded-full bg-bad/10 px-3 py-1 text-xs font-semibold text-ink">
                    <Lock aria-hidden className="size-3.5 text-bad" />
                    {copy.locked}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
