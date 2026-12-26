"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, Play, TriangleAlert } from "lucide-react";
import { saveTranscript } from "@/app/admin/lessons/[slug]/preview/actions";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/content/admin";
import { playerCopy } from "@/content/player";
import { editIssues, issueMessage, redistributeWords, STEP_MS } from "@/features/player/transcript-edit";
import type { AudioView } from "../audio-state";
import { inputClass } from "./brief-form";
import { StateNotice } from "./state-notice";

type EditableWord = { t: string; s: number; e: number; c?: number };
type EditableLine = {
  id: string;
  speaker: string;
  startMs: number;
  endMs: number;
  text: string;
  words: EditableWord[];
};

const copy = adminCopy.realAudio;
const editCopy = playerCopy.edit;
const SPEAKER_IDS = ["A", "B", "C"];

function cloneLines(lines: AudioView["lines"]): EditableLine[] {
  return lines.map((line) => ({
    id: line.id,
    speaker: line.speaker,
    startMs: line.startMs,
    endMs: line.endMs,
    text: line.text,
    words: line.words.map((w) => ({ t: w.t, s: w.s, e: w.e, ...(w.c !== undefined ? { c: w.c } : {}) })),
  }));
}

export function RecordedTranscriptEditor({
  slug,
  audio,
  audioUrl,
  speakers,
  canEdit,
}: {
  slug: string;
  audio: AudioView;
  audioUrl: string;
  speakers: { id: string; name: string }[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const threshold = audio.lowConfidenceThreshold ?? 0.7;
  const [lines, setLines] = useState<EditableLine[]>(() => cloneLines(audio.lines));
  const [selected, setSelected] = useState<{ segIndex: number; wordIndex: number }>({
    segIndex: 0,
    wordIndex: 0,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const snippetRef = useRef<HTMLAudioElement | null>(null);
  const stopTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (stopTimerRef.current !== null) {
        window.clearTimeout(stopTimerRef.current);
        stopTimerRef.current = null;
      }
      snippetRef.current?.pause();
    };
  }, []);

  const lowConfidenceLocations = useMemo(() => {
    const list: { segIndex: number; wordIndex: number }[] = [];
    lines.forEach((line, segIndex) => {
      line.words.forEach((w, wordIndex) => {
        if (w.c !== undefined && w.c < threshold) {
          list.push({ segIndex, wordIndex });
        }
      });
    });
    return list;
  }, [lines, threshold]);

  const speakerOptions = useMemo(() => {
    const ids = new Set<string>(SPEAKER_IDS);
    for (const s of speakers) ids.add(s.id);
    for (const l of lines) ids.add(l.speaker);
    return Array.from(ids)
      .sort()
      .map((id) => ({
        id,
        label: speakers.find((s) => s.id === id)?.name ? `${id} — ${speakers.find((s) => s.id === id)?.name}` : id,
      }));
  }, [speakers, lines]);

  const dirty = useMemo(
    () => JSON.stringify(lines) !== JSON.stringify(cloneLines(audio.lines)),
    [lines, audio.lines],
  );

  const currentLine = lines[selected.segIndex] ?? lines[0];
  const currentWord = currentLine?.words[selected.wordIndex] ?? currentLine?.words[0];

  const currentIssues = useMemo(() => {
    if (!currentLine) return [];
    return editIssues(
      { id: currentLine.id, speaker: currentLine.speaker, text: currentLine.text, words: currentLine.words },
      { startMs: currentLine.startMs, endMs: currentLine.endMs },
    );
  }, [currentLine]);

  function playSlice(startMs: number, endMs: number) {
    const el = snippetRef.current;
    if (!el) return;
    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    el.currentTime = startMs / 1000;
    void el.play().catch(() => undefined);
    const dur = Math.max(80, endMs - startMs);
    stopTimerRef.current = window.setTimeout(() => {
      el.pause();
      stopTimerRef.current = null;
    }, dur);
  }

  function jumpToNextLowConfidence() {
    if (lowConfidenceLocations.length === 0) return;
    const next =
      lowConfidenceLocations.find(
        (loc) =>
          loc.segIndex > selected.segIndex ||
          (loc.segIndex === selected.segIndex && loc.wordIndex > selected.wordIndex),
      ) ?? lowConfidenceLocations[0];
    setSelected(next);
  }

  function updateLineText(segIndex: number, nextText: string) {
    setSavedNotice(null);
    setLines((prev) =>
      prev.map((line, i) => {
        if (i !== segIndex) return line;
        const nextWords = redistributeWords(nextText, line.words, line.startMs, line.endMs);
        return {
          ...line,
          text: nextText,
          words: nextWords.length > 0 ? nextWords : line.words,
        };
      }),
    );
    setSelected({ segIndex, wordIndex: 0 });
  }

  function updateSpeaker(segIndex: number, nextSpeaker: string) {
    setSavedNotice(null);
    setLines((prev) => prev.map((line, i) => (i === segIndex ? { ...line, speaker: nextSpeaker } : line)));
  }

  function nudgeWord(segIndex: number, wordIndex: number, field: "s" | "e", deltaMs: number) {
    setSavedNotice(null);
    setLines((prev) =>
      prev.map((line, i) => {
        if (i !== segIndex) return line;
        return {
          ...line,
          words: line.words.map((w, wi) => {
            if (wi !== wordIndex) return w;
            const nextVal = Math.max(line.startMs, Math.min(line.endMs, w[field] + deltaMs));
            const updated: EditableWord = { t: w.t, s: w.s, e: w.e, [field]: nextVal };
            return updated;
          }),
        };
      }),
    );
  }

  async function handleSave() {
    setError(null);
    setSavedNotice(null);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const issues = editIssues(
        { id: line.id, speaker: line.speaker, text: line.text, words: line.words },
        { startMs: line.startMs, endMs: line.endMs },
      );
      if (issues.length > 0) {
        const first = issues[0];
        setSelected({ segIndex: i, wordIndex: first.wordIndex ?? 0 });
        setError(issueMessage(first, { word: line.words[first.wordIndex ?? 0]?.t ?? "", sentence: i + 1 }));
        return;
      }
    }

    setSaving(true);
    try {
      const result = await saveTranscript({
        slug,
        source: "local",
        base: audio.createdAt,
        segments: lines.map((line) => ({
          id: line.id,
          speaker: line.speaker,
          text: line.text,
          words: line.words.map((w) => ({ t: w.t, s: w.s, e: w.e })),
        })),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSavedNotice(copy.savedTranscript);
      router.refresh();
    } catch {
      setError("Không lưu được bản sửa transcript.");
    } finally {
      setSaving(false);
    }
  }

  function handleReset() {
    setLines(cloneLines(audio.lines));
    setError(null);
    setSavedNotice(null);
  }

  return (
    <div className="flex flex-col gap-6">
      <audio ref={snippetRef} src={audioUrl} preload="metadata" className="hidden" />

      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
          lowConfidenceLocations.length > 0
            ? "border-warn/40 bg-warn/10 text-ink"
            : "border-good/30 bg-good/10 text-ink"
        }`}
      >
        <div className="flex items-center gap-2.5">
          {lowConfidenceLocations.length > 0 ? (
            <TriangleAlert className="size-5 shrink-0 text-warn" aria-hidden />
          ) : (
            <CircleCheck className="size-5 shrink-0 text-good" aria-hidden />
          )}
          <span className="text-base font-semibold">
            {lowConfidenceLocations.length > 0
              ? copy.lowConfidenceSummary(lowConfidenceLocations.length)
              : copy.lowConfidenceNone}
          </span>
        </div>
        {lowConfidenceLocations.length > 0 ? (
          <button
            type="button"
            onClick={jumpToNextLowConfidence}
            className="inline-flex min-h-11 items-center rounded-full border border-ink/20 bg-white px-4 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-azure/10"
          >
            {copy.nextLowConfidence}
          </button>
        ) : null}
      </div>

      <ol className="flex flex-col gap-3">
        {lines.map((line, segIndex) => (
          <li key={line.id} className="rounded-2xl border border-ink/10 bg-white p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-ink-soft">
              <span>{line.id}</span>
              <span>·</span>
              <span>{line.speaker}</span>
            </div>
            <div lang="en" className="flex flex-wrap items-center gap-1.5 text-lg leading-relaxed sm:text-xl">
              {line.words.map((word, wordIndex) => {
                const isLow = word.c !== undefined && word.c < threshold;
                const pct = word.c !== undefined ? Math.round(word.c * 100) : null;
                const isSelected = selected.segIndex === segIndex && selected.wordIndex === wordIndex;
                return (
                  <button
                    key={`${line.id}-${wordIndex}`}
                    type="button"
                    onClick={() => setSelected({ segIndex, wordIndex })}
                    title={
                      pct !== null
                        ? isLow
                          ? copy.confidenceNeedsCheck(pct)
                          : copy.confidenceLabel(pct)
                        : undefined
                    }
                    aria-label={
                      pct !== null
                        ? `${word.t} (${isLow ? copy.confidenceNeedsCheck(pct) : copy.confidenceLabel(pct)})`
                        : word.t
                    }
                    className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-md px-2 py-1 text-left transition-colors duration-150 ${
                      isLow
                        ? "border border-warn bg-warn/20 text-ink"
                        : "border border-transparent hover:bg-mist"
                    } ${isSelected ? "ring-2 ring-azure" : ""}`}
                  >
                    <span>{word.t}</span>
                    {isLow ? <TriangleAlert className="inline size-3.5 shrink-0 text-warn" aria-hidden /> : null}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ol>

      {canEdit && currentLine && currentWord ? (
        <div className="flex flex-col gap-4 rounded-2xl border border-ink/15 bg-mist p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-base font-semibold text-ink">
              Câu {selected.segIndex + 1} ({currentLine.id}) · Từ đang chọn:{" "}
              <span lang="en" className="underline decoration-azure decoration-2">
                {currentWord.t}
              </span>
              {currentWord.c !== undefined ? (
                <span className="ml-2 text-sm font-normal text-ink-soft">
                  ({copy.confidenceLabel(Math.round(currentWord.c * 100))})
                </span>
              ) : null}
            </p>
            <div className="flex items-center gap-2">
              <label htmlFor="recorded-speaker-select" className="text-sm font-semibold text-ink">
                {copy.speakerLabel}
              </label>
              <select
                id="recorded-speaker-select"
                className="min-h-11 rounded-xl border border-ink/20 bg-white px-3 text-sm text-ink"
                value={currentLine.speaker}
                onChange={(e) => updateSpeaker(selected.segIndex, e.target.value)}
              >
                {speakerOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="recorded-sentence-text" className="text-sm font-semibold text-ink">
              {copy.sentenceLabel}
            </label>
            <input
              id="recorded-sentence-text"
              lang="en"
              className={`${inputClass} mt-1.5`}
              value={currentLine.text}
              onChange={(e) => updateLineText(selected.segIndex, e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-3">
              <span className="text-sm font-semibold text-ink">{editCopy.start}:</span>
              <span className="text-sm tabular-nums text-ink">{currentWord.s} ms</span>
              <button
                type="button"
                aria-label={editCopy.startBack}
                onClick={() => nudgeWord(selected.segIndex, selected.wordIndex, "s", -STEP_MS)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-ink/20 px-2.5 text-sm font-semibold text-ink hover:bg-mist"
              >
                −10
              </button>
              <button
                type="button"
                aria-label={editCopy.startForward}
                onClick={() => nudgeWord(selected.segIndex, selected.wordIndex, "s", STEP_MS)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-ink/20 px-2.5 text-sm font-semibold text-ink hover:bg-mist"
              >
                +10
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-3">
              <span className="text-sm font-semibold text-ink">{editCopy.end}:</span>
              <span className="text-sm tabular-nums text-ink">{currentWord.e} ms</span>
              <button
                type="button"
                aria-label={editCopy.endBack}
                onClick={() => nudgeWord(selected.segIndex, selected.wordIndex, "e", -STEP_MS)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-ink/20 px-2.5 text-sm font-semibold text-ink hover:bg-mist"
              >
                −10
              </button>
              <button
                type="button"
                aria-label={editCopy.endForward}
                onClick={() => nudgeWord(selected.segIndex, selected.wordIndex, "e", STEP_MS)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-ink/20 px-2.5 text-sm font-semibold text-ink hover:bg-mist"
              >
                +10
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => playSlice(currentWord.s, currentWord.e)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ink/20 bg-white px-4 text-sm font-semibold text-ink hover:bg-azure/10"
            >
              <Play className="size-4" aria-hidden />
              {editCopy.listenWord}
            </button>
            <button
              type="button"
              onClick={() => playSlice(currentLine.startMs, currentLine.endMs)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ink/20 bg-white px-4 text-sm font-semibold text-ink hover:bg-azure/10"
            >
              <Play className="size-4" aria-hidden />
              {editCopy.listenSentence}
            </button>
          </div>

          {currentIssues.length > 0 ? (
            <StateNotice tone="error">
              {issueMessage(currentIssues[0], {
                word: currentLine.words[currentIssues[0].wordIndex ?? 0]?.t ?? "",
                sentence: selected.segIndex + 1,
              })}
            </StateNotice>
          ) : null}

          {error ? <StateNotice tone="error">{error}</StateNotice> : null}
          {savedNotice ? <StateNotice>{savedNotice}</StateNotice> : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button tone="blue" type="button" onClick={handleSave} disabled={saving || !dirty}>
              {saving ? copy.savingTranscript : copy.saveTranscript}
            </Button>
            <button
              type="button"
              onClick={handleReset}
              disabled={saving || !dirty}
              className="inline-flex min-h-11 items-center rounded-full border border-ink/20 bg-white px-5 text-sm font-semibold text-ink disabled:opacity-50"
            >
              {copy.cancelTranscript}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
