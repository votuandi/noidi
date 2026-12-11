"use client";

import { testsCopy } from "@/content/tests";
import type { McqGradeResponse, McqPublicQuestion } from "../mcq";
import { McqTest } from "./mcq-test";

const TEST_PARTS = [
  { id: "mcq", label: testsCopy.parts.mcq, enabled: true },
  { id: "gaps", label: testsCopy.parts.gaps, enabled: false },
  { id: "dictation", label: testsCopy.parts.dictation, enabled: false },
  { id: "summary", label: testsCopy.parts.summary, enabled: false },
] as const;

export function TestStep({
  questions,
  audioUrl,
  durationMs,
  mode,
  onSubmitMcq,
}: {
  questions: McqPublicQuestion[];
  audioUrl: string | null;
  durationMs: number;
  mode: "learner" | "preview";
  onSubmitMcq: (answers: Record<string, number>, practiceMode: boolean) => Promise<McqGradeResponse>;
}) {
  return (
    <div className="flex flex-col gap-6">
      <nav aria-label={testsCopy.partNav} className="overflow-x-auto">
        <div className="inline-flex min-w-full items-center gap-2 rounded-2xl bg-mist p-2">
          {TEST_PARTS.map((part) => (
            <button
              key={part.id}
              type="button"
              disabled={!part.enabled}
              aria-current={part.enabled ? "page" : undefined}
              className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                part.enabled
                  ? "bg-azure text-white"
                  : "cursor-not-allowed bg-white/70 text-ink-soft opacity-70"
              }`}
            >
              <span>{part.label}</span>
              {!part.enabled ? (
                <span className="rounded-full bg-mist px-2 py-0.5 text-xs font-medium text-ink-soft">
                  {testsCopy.soon}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </nav>

      <McqTest
        questions={questions}
        audioUrl={audioUrl}
        durationMs={durationMs}
        mode={mode}
        onSubmit={onSubmitMcq}
      />
    </div>
  );
}
