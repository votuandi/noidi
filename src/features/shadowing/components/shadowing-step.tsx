"use client";

import { useMemo, useRef, useState } from "react";
import { Lock, Play, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shadowingCopy as copy } from "@/content/shadowing";
import { testsCopy } from "@/content/tests";
import { StateNotice } from "@/features/admin/components/state-notice";
import type { PlayerLesson } from "@/features/player/controls";
import type { MissedSentenceView } from "@/features/tests/results";
import { useClipPlayer } from "@/features/vocab/use-clip-player";
import type { CefrLevel, SpeechColorThresholds } from "@/lib/scoring/thresholds";
import type { SavedRecordingPair } from "@/lib/scoring/types";
import { buildPracticePlan } from "../chunks";
import { SHADOW_MODES, modeAvailability } from "../mic-check";
import { buildRepeatQueue } from "../queue";
import { useMicCheck } from "../use-mic-check";
import { MicCheckPanel } from "./mic-check-panel";
import { RepeatSession } from "./repeat-session";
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
}) {
  const { phase, result, level, start } = useMicCheck();
  const availability = modeAvailability(phase === "done" ? result : null);
  const locked = SHADOW_MODES.some((m) => availability[m].locked);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const clip = useClipPlayer(audioRef);
  const prioritized = prioritySegments.slice(0, 5);
  const [activeMode, setActiveMode] = useState<"none" | "repeat" | "shadowText">("none");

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

  const canStartRepeat = repeatItems.length > 0 && effectiveAudioUrl !== null;
  const canStartShadowText =
    Boolean(lesson && lesson.segments.length > 0 && effectiveAudioUrl !== null) &&
    !availability.shadowText.locked;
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
          audioUrl={effectiveAudioUrl}
          shadowPassages={shadowPassages}
          speakerLocked={availability.shadowText.locked}
          micCheckedGood={micCheckedGood}
          learnerLevel={learnerLevel}
          speechThresholds={speechThresholds}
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
                {shadowMode === "repeat" ? (
                  <div className="mt-auto pt-1">
                    <Button
                      tone="blue"
                      disabled={!canStartRepeat}
                      onClick={() => {
                        clip.stop();
                        setActiveMode("repeat");
                      }}
                    >
                      {copy.repeat.start}
                    </Button>
                  </div>
                ) : shadowMode === "shadowText" && !availability.shadowText.locked ? (
                  <div className="mt-auto pt-1">
                    <Button
                      tone="blue"
                      disabled={!canStartShadowText}
                      onClick={() => {
                        clip.stop();
                        setActiveMode("shadowText");
                      }}
                    >
                      {copy.shadowText.start}
                    </Button>
                  </div>
                ) : (
                  <span
                    className={`mt-auto inline-flex items-center gap-1 self-start rounded-full px-3 py-1 text-xs font-semibold ${
                      availability[shadowMode].locked ? "bg-bad/10 text-ink" : "bg-mist text-ink"
                    }`}
                  >
                    {availability[shadowMode].locked ? (
                      <Lock aria-hidden className="size-3.5 text-bad" />
                    ) : null}
                    {availability[shadowMode].locked ? copy.locked : copy.soon}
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
