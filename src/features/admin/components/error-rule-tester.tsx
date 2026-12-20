"use client";

import { useState } from "react";
import { CheckCircle2, FileEdit, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/content/admin";
import {
  SAMPLE_ASSESSMENTS,
  matchErrorRules,
  type MatchedErrorRule,
  type VnErrorRuleRecord,
} from "@/lib/scoring/error-rules";
import type { WordScore } from "@/lib/scoring/types";
import { StateNotice } from "./state-notice";

const copy = adminCopy.errorRulesPage;
const t = copy.tester;

type InputMode = "preset" | "json";

const VALID_ERROR_TYPES = new Set(["none", "mispronunciation", "omission", "insertion"]);

function parseAssessmentWords(raw: string): WordScore[] | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const rawWords = (parsed as { words?: unknown }).words;
    if (!Array.isArray(rawWords)) return null;

    const normalized: WordScore[] = [];
    for (let i = 0; i < rawWords.length; i += 1) {
      const item = rawWords[i];
      if (!item || typeof item !== "object" || Array.isArray(item)) return null;
      const w = item as Record<string, unknown>;
      if (typeof w.word !== "string" || !w.word.trim()) return null;
      if (!Array.isArray(w.phonemes)) return null;

      const phonemes: WordScore["phonemes"] = [];
      for (const p of w.phonemes) {
        if (!p || typeof p !== "object" || Array.isArray(p)) return null;
        const pr = p as Record<string, unknown>;
        if (typeof pr.phoneme !== "string") return null;
        const pScore =
          typeof pr.score === "number" && Number.isFinite(pr.score) ? pr.score : null;
        phonemes.push({ phoneme: pr.phoneme, score: pScore });
      }

      const errorType =
        typeof w.errorType === "string" && VALID_ERROR_TYPES.has(w.errorType)
          ? (w.errorType as WordScore["errorType"])
          : "none";

      normalized.push({
        index: typeof w.index === "number" && Number.isInteger(w.index) ? w.index : i,
        word: w.word,
        score: typeof w.score === "number" && Number.isFinite(w.score) ? w.score : null,
        errorType,
        startMs: typeof w.startMs === "number" && Number.isFinite(w.startMs) ? w.startMs : null,
        endMs: typeof w.endMs === "number" && Number.isFinite(w.endMs) ? w.endMs : null,
        phonemes,
      });
    }

    return normalized;
  } catch {
    return null;
  }
}

function scoreToneClass(score: number | null): string {
  if (score === null) return "bg-mist text-ink-soft";
  if (score >= 80) return "bg-good/15 text-good";
  if (score >= 60) return "bg-warn/15 text-warn";
  return "bg-bad/15 text-bad";
}

export function ErrorRuleTester({ rules }: { rules: VnErrorRuleRecord[] }) {
  const [inputMode, setInputMode] = useState<InputMode>("preset");
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    SAMPLE_ASSESSMENTS[0]!.id,
  );
  const [jsonInput, setJsonInput] = useState<string>(() =>
    JSON.stringify(SAMPLE_ASSESSMENTS[0]!.assessment, null, 2),
  );
  const [parseError, setParseError] = useState<string | null>(null);
  const [evaluatedWords, setEvaluatedWords] = useState<WordScore[]>(
    () => SAMPLE_ASSESSMENTS[0]!.assessment.words,
  );
  const [matches, setMatches] = useState<MatchedErrorRule[]>(() =>
    matchErrorRules(SAMPLE_ASSESSMENTS[0]!.assessment, rules, { limit: 5 }),
  );

  function runMatching(words: WordScore[]) {
    setParseError(null);
    setEvaluatedWords(words);
    setMatches(matchErrorRules({ words }, rules, { limit: 5 }));
  }

  function handlePresetChange(presetId: string) {
    setSelectedPresetId(presetId);
    const preset = SAMPLE_ASSESSMENTS.find((item) => item.id === presetId);
    if (!preset) return;
    setJsonInput(JSON.stringify(preset.assessment, null, 2));
    runMatching(preset.assessment.words);
  }

  function handleRun() {
    if (inputMode === "preset") {
      const preset =
        SAMPLE_ASSESSMENTS.find((item) => item.id === selectedPresetId) ??
        SAMPLE_ASSESSMENTS[0]!;
      runMatching(preset.assessment.words);
      return;
    }

    const words = parseAssessmentWords(jsonInput);
    if (!words) {
      setParseError(t.invalidJson);
      return;
    }
    runMatching(words);
  }

  const activePreset =
    SAMPLE_ASSESSMENTS.find((item) => item.id === selectedPresetId) ??
    SAMPLE_ASSESSMENTS[0]!;

  return (
    <section className="flex flex-col gap-6 rounded-3xl border border-ink/10 bg-white p-5 sm:p-6">
      <div className="border-b border-ink/10 pb-4">
        <h2 className="font-display text-xl font-bold text-ink">{t.heading}</h2>
        <p className="mt-1 text-sm text-ink-soft">{t.description}</p>
        <p className="mt-1 text-xs text-ink-soft">{t.includeDraftNote}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={inputMode === "preset"}
          onClick={() => setInputMode("preset")}
          className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold transition-colors duration-200 motion-reduce:transition-none ${
            inputMode === "preset"
              ? "bg-ink text-white"
              : "bg-mist text-ink hover:bg-ink/10"
          }`}
        >
          {t.presetMode}
        </button>
        <button
          type="button"
          aria-pressed={inputMode === "json"}
          onClick={() => setInputMode("json")}
          className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold transition-colors duration-200 motion-reduce:transition-none ${
            inputMode === "json"
              ? "bg-ink text-white"
              : "bg-mist text-ink hover:bg-ink/10"
          }`}
        >
          {t.jsonMode}
        </button>
      </div>

      {inputMode === "preset" ? (
        <div className="flex flex-col gap-2">
          <label htmlFor="tester-preset" className="text-sm font-semibold text-ink">
            {t.sampleSelectLabel}
          </label>
          <select
            id="tester-preset"
            value={selectedPresetId}
            onChange={(event) => handlePresetChange(event.target.value)}
            className="min-h-11 w-full rounded-2xl border border-ink/15 bg-white px-4 py-2 text-sm text-ink"
          >
            {SAMPLE_ASSESSMENTS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
          <p className="text-xs text-ink-soft">{activePreset.description}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <label htmlFor="tester-json" className="text-sm font-semibold text-ink">
            {t.jsonInputLabel}
          </label>
          <textarea
            id="tester-json"
            rows={8}
            value={jsonInput}
            onChange={(event) => setJsonInput(event.target.value)}
            className="w-full rounded-2xl border border-ink/15 bg-mist/40 p-3 font-mono text-xs text-ink"
          />
        </div>
      )}

      <div>
        <Button tone="blue" onClick={handleRun} className="min-h-11 px-6 text-sm">
          <FlaskConical className="size-4" aria-hidden />
          {t.runButton}
        </Button>
      </div>

      {parseError ? <StateNotice tone="error">{parseError}</StateNotice> : null}

      <div className="flex flex-col gap-3">
        <h3 className="font-display text-base font-bold text-ink">
          {t.wordsHeading}
        </h3>
        <div className="flex flex-wrap gap-2.5">
          {evaluatedWords.map((word) => (
            <div
              key={`${word.index}-${word.word}`}
              className="flex flex-col gap-1.5 rounded-2xl border border-ink/10 bg-mist/40 p-3"
            >
              <div className="flex items-center gap-2">
                <span lang="en" className="font-semibold text-ink">
                  {word.word}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-xs font-semibold ${scoreToneClass(
                    word.score,
                  )}`}
                >
                  {word.score ?? "—"}
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {word.phonemes.map((ph, idx) => (
                  <span
                    key={`${ph.phoneme}-${idx}`}
                    className={`rounded-lg px-1.5 py-0.5 font-mono text-xs ${scoreToneClass(
                      ph.score,
                    )}`}
                  >
                    /{ph.phoneme}/ {ph.score ?? "—"}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="font-display text-base font-bold text-ink">
          {t.matchedHeading} ({matches.length})
        </h3>
        {matches.length === 0 ? (
          <div className="rounded-2xl bg-mist p-4 text-sm text-ink-soft">
            {t.noMatches}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {matches.map((hit) => {
              const isApproved = hit.rule.status === "approved";
              return (
                <article
                  key={hit.rule.id}
                  className="flex flex-col gap-2 rounded-2xl border border-ink/10 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-display text-base font-bold text-ink">
                      {hit.rule.titleVi}
                    </h4>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        isApproved
                          ? "bg-good/15 text-good"
                          : "bg-warn/15 text-warn"
                      }`}
                    >
                      {isApproved ? (
                        <CheckCircle2 className="size-3.5" aria-hidden />
                      ) : (
                        <FileEdit className="size-3.5" aria-hidden />
                      )}
                      {isApproved
                        ? copy.statusLabels.approved
                        : copy.statusLabels.draft}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-xs">
                    {hit.evidence.map((ev, idx) => (
                      <span
                        key={`${ev.wordIndex}-${ev.phoneme}-${idx}`}
                        className="rounded-full bg-bad/10 px-2.5 py-0.5 font-mono font-semibold text-bad"
                      >
                        {ev.word}
                        {ev.phoneme ? ` /${ev.phoneme}/` : ""} ({ev.score ?? "—"})
                      </span>
                    ))}
                  </div>

                  <p className="text-sm text-ink">{hit.rule.explainVi}</p>
                  <p className="rounded-xl bg-mist/60 px-3 py-2 text-xs text-ink-soft">
                    <strong className="text-ink">Mẹo:</strong> {hit.rule.tipVi}
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
