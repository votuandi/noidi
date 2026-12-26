"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Mic, Square, XCircle } from "lucide-react";
import {
  FIT_FEEDBACK_LABELS,
  GOAL_LABELS,
  LEVEL_LABELS,
  placementCopy,
} from "@/content/placement";
import { DAILY_GOAL_OPTIONS } from "@/features/habits/config";
import {
  CEFR_LEVELS,
  DEFAULT_LEVEL,
  FIT_FEEDBACK_OPTIONS,
  LEARNING_GOALS,
  SPEAKING_PROMPTS,
  type CefrLevel,
  type FitFeedback,
  type LearningGoal,
  type PlacementBand,
  type SpeakingPrompt,
} from "@/features/placement/config";
import type { PlacementPublicClip } from "@/features/placement/data";
import type { RecommendedLesson } from "@/features/placement/scoring";
import { createWavRecorder, type WavRecorder } from "@/features/scoring/recorder";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/button-link";
import { ClipPlayer } from "./clip-player";

const copy = placementCopy.onboarding;
const TOTAL_STEPS = 5;

type ClipFeedback = {
  band: PlacementBand;
  passed: boolean;
  score: number;
  dictationScore: number;
  questionCorrect: boolean;
  expectedText: string;
  stoppedEarly: boolean;
  nextBand: PlacementBand | null;
};

type CompleteResult = {
  listenLevel: CefrLevel;
  speakLevel: CefrLevel;
  highestBand: PlacementBand | null;
  stoppedEarly: boolean;
  skippedSpeaking: boolean;
  recommendedLesson: RecommendedLesson | null;
};

export type OnboardingInitialValues = {
  goal: LearningGoal;
  dailyMinutes: (typeof DAILY_GOAL_OPTIONS)[number];
  reminderEnabled: boolean;
  reminderTime: string;
  timezone: string;
};

function formatDuration(ms: number): string {
  const sec = Math.max(1, Math.round(ms / 1000));
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  return min > 0 ? `${min} phút ${rem > 0 ? `${rem} giây` : ""}`.trim() : `${sec} giây`;
}

export function OnboardingFlow({
  initial,
}: {
  initial: OnboardingInitialValues;
}) {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [goal, setGoal] = useState<LearningGoal>(initial.goal);
  const [dailyMinutes, setDailyMinutes] = useState<number>(initial.dailyMinutes);
  const [reminderEnabled, setReminderEnabled] = useState<boolean>(initial.reminderEnabled);
  const [reminderTime, setReminderTime] = useState<string>(initial.reminderTime);
  const [timezone, setTimezone] = useState<string>(initial.timezone);

  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [clips, setClips] = useState<PlacementPublicClip[]>([]);
  const [speakingPrompts, setSpeakingPrompts] = useState<readonly SpeakingPrompt[]>(SPEAKING_PROMPTS);
  const [manualLevel, setManualLevel] = useState<CefrLevel>(DEFAULT_LEVEL);

  // Step 3 state
  const [clipIndex, setClipIndex] = useState(0);
  const [dictation, setDictation] = useState("");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [clipFeedback, setClipFeedback] = useState<ClipFeedback | null>(null);

  // Step 4 state
  const [speakIndex, setSpeakIndex] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [speakingScores, setSpeakingScores] = useState<Record<number, number>>({});
  const [micSupported, setMicSupported] = useState(true);
  const recorderRef = useRef<WavRecorder | null>(null);
  const mountedRef = useRef(true);
  const startingRef = useRef(false);

  // Step 5 state
  const [result, setResult] = useState<CompleteResult | null>(null);
  const [fitFeedback, setFitFeedback] = useState<FitFeedback | null>(null);
  const [feedbackSaved, setFeedbackSaved] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    const id = window.setTimeout(() => {
      try {
        const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (detected) setTimezone(detected);
      } catch {
        // Giữ múi giờ mặc định
      }
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== "function"
      ) {
        setMicSupported(false);
      }
    }, 0);
    return () => {
      mountedRef.current = false;
      window.clearTimeout(id);
      recorderRef.current?.cancel();
    };
  }, []);

  const progressPct = Math.round((step / TOTAL_STEPS) * 100);
  const currentClip = clips[clipIndex] ?? null;
  const currentPrompt = speakingPrompts[speakIndex] ?? SPEAKING_PROMPTS[0];

  async function handleStartPlacement() {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/placement/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          goal,
          dailyMinutes,
          reminderEnabled,
          reminderTime: reminderEnabled ? reminderTime : null,
          timezone,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.attemptId) {
        setError(data?.error ?? "Không thể bắt đầu bài xếp trình độ. Thử lại sau.");
        return;
      }
      setAttemptId(data.attemptId);
      setClips(Array.isArray(data.items) ? data.items : []);
      if (Array.isArray(data.speakingPrompts) && data.speakingPrompts.length > 0) {
        setSpeakingPrompts(data.speakingPrompts);
      }
      setClipIndex(0);
      setDictation("");
      setSelectedIndex(null);
      setClipFeedback(null);
      setStep(3);
    } catch {
      setError("Không thể kết nối máy chủ. Thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitClip(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!attemptId || !currentClip || selectedIndex === null) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/placement/answer", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          attemptId,
          band: currentClip.band,
          dictation,
          selectedIndex,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        setError(data?.error ?? "Không chấm được đoạn này. Thử lại sau.");
        return;
      }
      setClipFeedback(data as ClipFeedback);
    } catch {
      setError("Không thể kết nối máy chủ. Thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  function handleAdvanceAfterClip() {
    if (!clipFeedback) return;
    const isFinished =
      clipFeedback.stoppedEarly ||
      clipFeedback.nextBand === null ||
      clipIndex + 1 >= clips.length;

    if (isFinished) {
      setStep(4);
      setError(null);
      return;
    }

    setClipIndex((prev) => prev + 1);
    setDictation("");
    setSelectedIndex(null);
    setClipFeedback(null);
    setError(null);
  }

  async function handleToggleRecording() {
    if (!attemptId) return;
    setError(null);

    if (isRecording) {
      const rec = recorderRef.current;
      if (!rec) return;
      setBusy(true);
      try {
        const recorded = await rec.stop();
        setIsRecording(false);
        const fd = new FormData();
        fd.set("attemptId", attemptId);
        fd.set("sentenceIndex", String(currentPrompt.index));
        fd.set("audio", recorded.blob, `placement-${currentPrompt.index}.wav`);

        const res = await fetch("/api/placement/speak", {
          method: "POST",
          body: fd,
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data) {
          setError(
            res.status === 503
              ? copy.speechUnavailable
              : (data?.error ?? "Không chấm được câu nói. Bạn có thể thử lại hoặc bỏ qua."),
          );
          return;
        }
        setSpeakingScores((prev) => ({
          ...prev,
          [currentPrompt.index]: Number(data.score ?? 0),
        }));
      } catch {
        setIsRecording(false);
        setError("Không thể ghi hoặc gửi bản thu âm. Bạn có thể bỏ qua bước nói.");
      } finally {
        setBusy(false);
      }
      return;
    }

    if (startingRef.current || busy) return;
    startingRef.current = true;
    setBusy(true);
    try {
      const rec = createWavRecorder();
      recorderRef.current = rec;
      await rec.start();
      if (!mountedRef.current) {
        rec.cancel();
        return;
      }
      setIsRecording(true);
    } catch {
      recorderRef.current = null;
      if (mountedRef.current) {
        setIsRecording(false);
        setError(copy.micUnsupported);
      }
    } finally {
      startingRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  }

  async function handleComplete(skipSpeaking: boolean) {
    if (!attemptId) return;
    recorderRef.current?.cancel();
    setIsRecording(false);
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/placement/complete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          attemptId,
          skipSpeaking,
          ...(clips.length === 0 ? { manualLevel } : {}),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        setError(data?.error ?? "Không lưu được kết quả xếp trình độ.");
        return;
      }
      setResult(data as CompleteResult);
      setStep(5);
    } catch {
      setError("Không thể kết nối máy chủ. Thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  async function handleFeedback(choice: FitFeedback) {
    setFitFeedback(choice);
    setError(null);
    try {
      const res = await fetch("/api/placement/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ feedback: choice }),
      });
      if (res.ok) {
        setFeedbackSaved(true);
      }
    } catch {
      // Giữ trải nghiệm mượt nếu mạng yếu
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-sm font-semibold text-ink-soft">
          <span>{copy.stepCounter(step, TOTAL_STEPS)}</span>
          <span className="tabular-nums">{progressPct}%</span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={step}
          aria-valuemin={1}
          aria-valuemax={TOTAL_STEPS}
          aria-label={copy.pageTitle}
          className="h-2.5 w-full overflow-hidden rounded-full bg-mist"
        >
          <div
            className="h-full rounded-full bg-azure transition-[width] duration-300 ease-out motion-reduce:transition-none"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-2xl border border-bad/30 bg-white p-4 text-sm text-bad">
          {error}
        </p>
      ) : null}

      {step === 1 ? (
        <section className="flex flex-col gap-6 rounded-3xl bg-mist p-6 sm:p-8">
          <div>
            <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
              {copy.step1Title}
            </h1>
            <p className="mt-2 text-base text-ink-soft">{copy.step1Subtitle}</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {LEARNING_GOALS.map((g) => {
              const selected = goal === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGoal(g)}
                  aria-pressed={selected}
                  className={`flex min-h-16 flex-col items-start gap-1 rounded-2xl border-2 p-5 text-left transition-colors ${
                    selected
                      ? "border-azure bg-mist"
                      : "border-ink/10 bg-white hover:border-azure/40"
                  }`}
                >
                  <span className="text-base font-bold text-ink">{GOAL_LABELS[g].label}</span>
                  <span className="text-sm text-ink-soft">{GOAL_LABELS[g].description}</span>
                </button>
              );
            })}
          </div>

          <div className="flex justify-end">
            <Button tone="blue" onClick={() => setStep(2)}>
              {copy.continueButton}
            </Button>
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="flex flex-col gap-6 rounded-3xl bg-mist p-6 sm:p-8">
          <div>
            <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
              {copy.step2Title}
            </h1>
            <p className="mt-2 text-base text-ink-soft">{copy.step2Subtitle}</p>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-ink">{copy.dailyMinutesLabel}</span>
            <div className="flex flex-wrap gap-3">
              {DAILY_GOAL_OPTIONS.map((minutes) => {
                const selected = dailyMinutes === minutes;
                return (
                  <button
                    key={minutes}
                    type="button"
                    onClick={() => setDailyMinutes(minutes)}
                    aria-pressed={selected}
                    className={`min-h-11 rounded-full border-2 px-5 text-sm font-semibold transition-colors ${
                      selected
                        ? "border-azure bg-azure text-white"
                        : "border-ink/15 bg-white text-ink hover:border-azure/50"
                    }`}
                  >
                    {copy.minuteOption(minutes)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-4 rounded-2xl border border-ink/10 bg-white p-5">
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
              <span className="text-base font-semibold text-ink">{copy.reminderToggle}</span>
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => setReminderEnabled(e.target.checked)}
                className="size-5 accent-azure"
              />
            </label>

            {reminderEnabled ? (
              <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink">
                <span>{copy.reminderTimeLabel}</span>
                <input
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="min-h-11 w-40 rounded-xl border border-ink/20 bg-white px-3 text-base font-normal text-ink"
                />
              </label>
            ) : null}

            <p className="text-xs text-ink-soft">
              {copy.timezoneLabel}: <span className="font-semibold text-ink">{timezone}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button tone="outlineInk" onClick={() => setStep(1)} disabled={busy}>
              {copy.backButton}
            </Button>
            <Button tone="blue" onClick={handleStartPlacement} disabled={busy}>
              {busy ? copy.startingButton : copy.startListeningButton}
            </Button>
          </div>
        </section>
      ) : null}

      {step === 3 ? (
        <section className="flex flex-col gap-6 rounded-3xl bg-mist p-6 sm:p-8">
          {clips.length === 0 ? (
            <>
              <div>
                <h1 className="font-display text-2xl font-bold text-ink">{copy.fallbackTitle}</h1>
                <p className="mt-2 text-base text-ink-soft">{copy.fallbackBody}</p>
              </div>
              <div className="grid gap-3">
                {CEFR_LEVELS.map((lvl) => {
                  const selected = manualLevel === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setManualLevel(lvl)}
                      aria-pressed={selected}
                      className={`flex min-h-16 flex-col items-start gap-1 rounded-2xl border-2 p-4 text-left ${
                        selected ? "border-azure bg-mist" : "border-ink/10 bg-white"
                      }`}
                    >
                      <span className="font-display text-lg font-bold text-ink">
                        {LEVEL_LABELS[lvl].short}
                      </span>
                      <span className="text-sm text-ink-soft">{LEVEL_LABELS[lvl].description}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-end">
                <Button tone="blue" onClick={() => setStep(4)}>
                  {copy.fallbackContinue}
                </Button>
              </div>
            </>
          ) : currentClip ? (
            <>
              <div>
                <p className="text-sm font-semibold text-azure">
                  {copy.step3Title} · {copy.step3BandPrefix} {currentClip.band}
                </p>
                <p className="mt-1 text-base text-ink-soft">{copy.step3Subtitle}</p>
              </div>

              <div className="flex flex-col gap-5 rounded-2xl border border-ink/10 bg-white p-5">
                <ClipPlayer
                  key={`${currentClip.band}-${currentClip.segmentId}`}
                  audioUrl={currentClip.audioUrl}
                  startMs={currentClip.startMs}
                  endMs={currentClip.endMs}
                />

                <form onSubmit={handleSubmitClip} className="flex flex-col gap-4">
                  <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink">
                    <span>{copy.dictationLabel}</span>
                    <textarea
                      lang="en"
                      rows={3}
                      value={dictation}
                      onChange={(e) => setDictation(e.target.value)}
                      disabled={clipFeedback !== null || busy}
                      placeholder={copy.dictationPlaceholder}
                      className="rounded-xl border border-ink/20 bg-white p-3 text-base font-normal text-ink disabled:bg-mist/50"
                    />
                  </label>

                  <fieldset className="flex flex-col gap-2">
                    <legend className="text-sm font-semibold text-ink">
                      {copy.questionLabel}
                    </legend>
                    <p className="text-base font-medium text-ink">{currentClip.question}</p>
                    <div className="mt-1 flex flex-col gap-2">
                      {currentClip.options.map((opt, idx) => (
                        <label
                          key={idx}
                          className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-4 py-2.5 text-sm ${
                            selectedIndex === idx
                              ? "border-azure bg-mist font-semibold text-ink"
                              : "border-ink/15 bg-white text-ink"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`placement-q-${currentClip.band}`}
                            checked={selectedIndex === idx}
                            onChange={() => setSelectedIndex(idx)}
                            disabled={clipFeedback !== null || busy}
                            className="size-4 accent-azure"
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  {!clipFeedback ? (
                    <div>
                      <Button
                        type="submit"
                        tone="blue"
                        disabled={busy || selectedIndex === null}
                      >
                        {busy ? copy.submittingClipButton : copy.submitClipButton}
                      </Button>
                    </div>
                  ) : null}
                </form>

                {clipFeedback ? (
                  <div
                    role="status"
                    className="flex flex-col gap-3 rounded-2xl border border-ink/10 bg-mist/60 p-4"
                  >
                    <div className="flex items-center gap-2 font-semibold">
                      {clipFeedback.passed ? (
                        <>
                          <CheckCircle2 className="size-5 text-good" aria-hidden />
                          <span className="text-good">
                            {copy.clipPassed} ({clipFeedback.score}/100)
                          </span>
                        </>
                      ) : (
                        <>
                          <XCircle className="size-5 text-warn" aria-hidden />
                          <span className="text-warn">
                            {copy.clipNotPassed} ({clipFeedback.score}/100)
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-sm text-ink-soft">
                      {copy.expectedSentenceLabel}{" "}
                      <span lang="en" className="font-semibold text-ink">
                        “{clipFeedback.expectedText}”
                      </span>
                    </p>
                    {clipFeedback.stoppedEarly ? (
                      <p className="text-sm text-ink-soft">{copy.stoppedEarlyNote}</p>
                    ) : null}
                    <div>
                      <Button tone="blue" onClick={handleAdvanceAfterClip}>
                        {clipFeedback.stoppedEarly ||
                        clipFeedback.nextBand === null ||
                        clipIndex + 1 >= clips.length
                          ? copy.goToSpeakingButton
                          : copy.nextClipButton}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
        </section>
      ) : null}

      {step === 4 ? (
        <section className="flex flex-col gap-6 rounded-3xl bg-mist p-6 sm:p-8">
          <div>
            <p className="text-sm font-semibold text-azure">
              {copy.sentenceProgress(speakIndex + 1, speakingPrompts.length)} ·{" "}
              {currentPrompt.level}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-ink">{copy.step4Title}</h1>
            <p className="mt-2 text-base text-ink-soft">{copy.step4Subtitle}</p>
          </div>

          <div className="flex flex-col gap-4 rounded-2xl border border-ink/10 bg-white p-6">
            <p lang="en" className="text-xl font-semibold leading-relaxed text-ink">
              “{currentPrompt.text}”
            </p>
            <p className="text-sm text-ink-soft">{currentPrompt.hintVi}</p>

            {!micSupported ? (
              <p role="status" className="text-sm text-warn">
                {copy.micUnsupported}
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  tone={isRecording ? "orange" : "blue"}
                  onClick={handleToggleRecording}
                  disabled={busy}
                >
                  {isRecording ? (
                    <>
                      <Square className="size-4" aria-hidden />
                      {copy.recordStop}
                    </>
                  ) : (
                    <>
                      <Mic className="size-4" aria-hidden />
                      {busy ? copy.scoringSpeech : copy.recordStart}
                    </>
                  )}
                </Button>

                {isRecording ? (
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-tangerine">
                    <span
                      aria-hidden
                      className="size-3 rounded-full bg-tangerine animate-ring motion-reduce:animate-none"
                    />
                    {copy.recordingActive}
                  </span>
                ) : null}
              </div>
            )}

            {speakingScores[currentPrompt.index] !== undefined ? (
              <p role="status" className="text-sm font-semibold text-good">
                {copy.speechScoreLabel(speakingScores[currentPrompt.index])}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              tone="outlineInk"
              onClick={() => handleComplete(true)}
              disabled={busy}
            >
              {copy.skipSpeakingButton}
            </Button>

            {speakIndex + 1 < speakingPrompts.length ? (
              <Button
                tone="blue"
                onClick={() => {
                  setSpeakIndex((prev) => prev + 1);
                  setError(null);
                }}
                disabled={busy || isRecording}
              >
                {copy.nextSentenceButton}
              </Button>
            ) : (
              <Button
                tone="orange"
                onClick={() => handleComplete(Object.keys(speakingScores).length === 0)}
                disabled={busy || isRecording}
              >
                {busy ? copy.finishingButton : copy.finishPlacementButton}
              </Button>
            )}
          </div>
        </section>
      ) : null}

      {step === 5 && result ? (
        <section className="flex flex-col gap-6 rounded-3xl bg-mist p-6 sm:p-8">
          <div>
            <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
              {copy.step5Title}
            </h1>
            <p className="mt-2 text-base text-ink-soft">{copy.step5Subtitle}</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-ink/10 bg-white p-5">
              <p className="text-sm font-semibold text-ink-soft">{copy.listenLevelTitle}</p>
              <p className="mt-1 font-display text-3xl font-extrabold text-azure">
                {result.listenLevel}
              </p>
              <p className="mt-1 text-sm text-ink-soft">
                {LEVEL_LABELS[result.listenLevel].description}
              </p>
            </div>

            <div className="rounded-2xl border border-ink/10 bg-white p-5">
              <p className="text-sm font-semibold text-ink-soft">{copy.speakLevelTitle}</p>
              <p className="mt-1 font-display text-3xl font-extrabold text-ink">
                {result.speakLevel}
              </p>
              <p className="mt-1 text-sm text-ink-soft">
                {result.skippedSpeaking
                  ? copy.skippedSpeakingNote
                  : LEVEL_LABELS[result.speakLevel].description}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-ink/10 bg-white p-6">
            <p className="text-sm font-semibold text-azure">{copy.recommendedHeading}</p>
            {result.recommendedLesson ? (
              <>
                <h2 className="font-display text-xl font-bold text-ink">
                  {result.recommendedLesson.title}
                </h2>
                <p className="text-sm text-ink-soft">
                  {result.recommendedLesson.cefr} ·{" "}
                  {formatDuration(result.recommendedLesson.durationMs)}
                </p>
                <div className="pt-2">
                  <ButtonLink
                    tone="orange"
                    href={`/lesson/${result.recommendedLesson.slug}`}
                  >
                    {copy.startRecommendedButton}
                  </ButtonLink>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-ink-soft">{copy.noRecommendedBody}</p>
                <div className="pt-2">
                  <ButtonLink tone="blue" href="/library">
                    {copy.browseLibraryButton}
                  </ButtonLink>
                </div>
              </>
            )}
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-ink/10 bg-white p-5">
            <p className="text-sm font-semibold text-ink">{copy.feedbackQuestion}</p>
            <div className="flex flex-wrap gap-2.5">
              {FIT_FEEDBACK_OPTIONS.map((option) => {
                const selected = fitFeedback === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => handleFeedback(option)}
                    aria-pressed={selected}
                    className={`min-h-11 rounded-full border-2 px-4 text-sm font-semibold transition-colors ${
                      selected
                        ? "border-azure bg-azure text-white"
                        : "border-ink/15 bg-white text-ink hover:border-azure/40"
                    }`}
                  >
                    {FIT_FEEDBACK_LABELS[option]}
                  </button>
                );
              })}
            </div>
            {feedbackSaved ? (
              <p role="status" className="text-sm font-medium text-good">
                {copy.feedbackThanks}
              </p>
            ) : null}
          </div>

          <div className="flex justify-end">
            <Link
              href="/settings"
              className="inline-flex min-h-11 items-center text-sm font-semibold text-azure hover:underline"
            >
              {copy.editInSettingsLink}
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}
