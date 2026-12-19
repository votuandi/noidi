"use client";

import { useRef } from "react";
import { Lock, Play, Square } from "lucide-react";
import { shadowingCopy as copy } from "@/content/shadowing";
import { testsCopy } from "@/content/tests";
import { StateNotice } from "@/features/admin/components/state-notice";
import type { MissedSentenceView } from "@/features/tests/results";
import { useClipPlayer } from "@/features/vocab/use-clip-player";
import { SHADOW_MODES, modeAvailability } from "../mic-check";
import { useMicCheck } from "../use-mic-check";
import { MicCheckPanel } from "./mic-check-panel";

export function ShadowingStep({
  prioritySegments = [],
  audioUrl = null,
}: {
  prioritySegments?: MissedSentenceView[];
  audioUrl?: string | null;
}) {
  const { phase, result, level, start } = useMicCheck();
  const availability = modeAvailability(phase === "done" ? result : null);
  const locked = SHADOW_MODES.some((mode) => availability[mode].locked);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const clip = useClipPlayer(audioRef);
  const prioritized = prioritySegments.slice(0, 5);

  return (
    <section
      aria-labelledby="shadowing-heading"
      className="flex flex-col gap-6 rounded-3xl bg-mist p-5 sm:p-8"
    >
      {audioUrl && prioritized.length > 0 ? (
        <audio ref={audioRef} src={audioUrl} preload="metadata" className="hidden" />
      ) : null}

      <h2 id="shadowing-heading" tabIndex={-1} className="font-display text-2xl font-bold text-ink">
        {copy.heading}
      </h2>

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
                  {audioUrl ? (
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
        {SHADOW_MODES.map((mode) => (
          <li key={mode} className="flex flex-col gap-2 rounded-2xl border border-ink/10 bg-white p-4">
            <p className="font-semibold text-ink">{copy.modes[mode].title}</p>
            <p className="text-sm text-ink-soft">{copy.modes[mode].description}</p>
            <span
              className={`inline-flex items-center gap-1 self-start rounded-full px-3 py-1 text-xs font-semibold ${
                availability[mode].locked ? "bg-bad/10 text-ink" : "bg-mist text-ink"
              }`}
            >
              {availability[mode].locked ? (
                <Lock aria-hidden className="size-3.5 text-bad" />
              ) : null}
              {availability[mode].locked ? copy.locked : copy.soon}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
