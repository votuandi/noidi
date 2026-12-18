"use client";

import { useState } from "react";
import { testsCopy } from "@/content/tests";
import type {
  DictationGradeResponse,
  DictationPublicItem,
  DictationSegment,
} from "../dictation";
import type { GapGradeResponse, GapPublicItem, GapSegment } from "../gaps";
import type { McqGradeResponse, McqPublicQuestion } from "../mcq";
import type {
  SummaryGradeResponse,
  SummaryLang,
  SummaryPublic,
} from "../summary";
import { DictationTest } from "./dictation-test";
import { GapTest } from "./gap-test";
import { McqTest } from "./mcq-test";
import { SummaryTest } from "./summary-test";

type ActivePart = "mcq" | "gaps" | "dictation" | "summary";

const TEST_PARTS = [
  { id: "mcq", label: testsCopy.parts.mcq, enabled: true },
  { id: "gaps", label: testsCopy.parts.gaps, enabled: true },
  { id: "dictation", label: testsCopy.parts.dictation, enabled: true },
  { id: "summary", label: testsCopy.parts.summary, enabled: true },
] as const;

export function TestStep({
  questions,
  gaps,
  segments,
  dictation,
  dictationSegments,
  summary,
  summaryRemainingToday,
  audioUrl,
  durationMs,
  mode,
  onSubmitMcq,
  onSubmitGaps,
  onSubmitDictation,
  onSubmitSummary,
}: {
  questions: McqPublicQuestion[];
  gaps: GapPublicItem[];
  segments: GapSegment[];
  dictation: DictationPublicItem[];
  dictationSegments: DictationSegment[];
  summary: SummaryPublic | null;
  summaryRemainingToday?: number;
  audioUrl: string | null;
  durationMs: number;
  mode: "learner" | "preview";
  onSubmitMcq: (answers: Record<string, number>, practiceMode: boolean) => Promise<McqGradeResponse>;
  onSubmitGaps: (answers: Record<string, string>) => Promise<GapGradeResponse>;
  onSubmitDictation: (answers: Record<string, string>) => Promise<DictationGradeResponse>;
  onSubmitSummary: (lang: SummaryLang, text: string) => Promise<SummaryGradeResponse>;
}) {
  const [activePart, setActivePart] = useState<ActivePart>("mcq");

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label={testsCopy.partNav} className="overflow-x-auto">
        <div className="inline-flex min-w-full items-center gap-2 rounded-2xl bg-mist p-2">
          {TEST_PARTS.map((part) => {
            const isActive = part.enabled && activePart === part.id;
            return (
              <button
                key={part.id}
                type="button"
                disabled={!part.enabled}
                aria-current={isActive ? "page" : undefined}
                onClick={part.enabled ? () => setActivePart(part.id) : undefined}
                className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                  isActive
                    ? "bg-azure text-white"
                    : part.enabled
                      ? "bg-white text-ink hover:bg-azure/10"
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
            );
          })}
        </div>
      </nav>

      {activePart === "mcq" ? (
        <McqTest
          questions={questions}
          audioUrl={audioUrl}
          durationMs={durationMs}
          mode={mode}
          onSubmit={onSubmitMcq}
        />
      ) : activePart === "gaps" ? (
        <GapTest
          segments={segments}
          gaps={gaps}
          audioUrl={audioUrl}
          mode={mode}
          onSubmit={onSubmitGaps}
        />
      ) : activePart === "dictation" ? (
        <DictationTest
          items={dictation}
          segments={dictationSegments}
          audioUrl={audioUrl}
          mode={mode}
          onSubmit={onSubmitDictation}
        />
      ) : (
        <SummaryTest
          summary={summary}
          remainingToday={summaryRemainingToday}
          mode={mode}
          onSubmit={onSubmitSummary}
        />
      )}
    </div>
  );
}
