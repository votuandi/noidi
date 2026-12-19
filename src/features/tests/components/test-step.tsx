"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { testsCopy } from "@/content/tests";
import type {
  DictationGradeResponse,
  DictationPublicItem,
  DictationSegment,
} from "../dictation";
import type { GapGradeResponse, GapPublicItem, GapSegment } from "../gaps";
import type { McqGradeResponse, McqPublicQuestion } from "../mcq";
import type { ListeningPartKey, ListeningResultPayload } from "../results";
import type {
  SummaryGradeResponse,
  SummaryLang,
  SummaryPublic,
} from "../summary";
import { DictationTest } from "./dictation-test";
import { GapTest } from "./gap-test";
import { ListeningResultView } from "./listening-result-view";
import { McqTest } from "./mcq-test";
import { SummaryTest } from "./summary-test";

type ActivePart = "mcq" | "gaps" | "dictation" | "summary" | "result";

const TEST_PARTS: readonly {
  id: ActivePart;
  label: string;
  partKey?: ListeningPartKey;
}[] = [
  { id: "mcq", label: testsCopy.parts.mcq, partKey: "mcq" },
  { id: "gaps", label: testsCopy.parts.gaps, partKey: "gap" },
  { id: "dictation", label: testsCopy.parts.dictation, partKey: "dictation" },
  { id: "summary", label: testsCopy.parts.summary, partKey: "summary" },
  { id: "result", label: testsCopy.parts.result },
];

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
  listeningResult,
  isFinalizing,
  finalizeError,
  onSubmitMcq,
  onSubmitGaps,
  onSubmitDictation,
  onSubmitSummary,
  onFinalizeResult,
  onGoShadowing,
  onRetakeAll,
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
  listeningResult: ListeningResultPayload;
  isFinalizing: boolean;
  finalizeError: string | null;
  onSubmitMcq: (answers: Record<string, number>, practiceMode: boolean) => Promise<McqGradeResponse>;
  onSubmitGaps: (answers: Record<string, string>) => Promise<GapGradeResponse>;
  onSubmitDictation: (answers: Record<string, string>) => Promise<DictationGradeResponse>;
  onSubmitSummary: (lang: SummaryLang, text: string) => Promise<SummaryGradeResponse>;
  onFinalizeResult: () => Promise<boolean>;
  onGoShadowing: () => void;
  onRetakeAll: () => void;
}) {
  const [activePart, setActivePart] = useState<ActivePart>("mcq");
  const [roundKey, setRoundKey] = useState(0);
  const resultHeadingRef = useRef<HTMLHeadingElement | null>(null);

  const completedParts = listeningResult.pendingParts;
  const latestResultId = listeningResult.latest?.id ?? null;
  const shouldFocusResultRef = useRef(false);

  useEffect(() => {
    if (shouldFocusResultRef.current && activePart === "result" && latestResultId) {
      shouldFocusResultRef.current = false;
      resultHeadingRef.current?.focus();
    }
  }, [activePart, latestResultId]);

  async function handleFinalize() {
    setActivePart("result");
    const ok = await onFinalizeResult();
    if (ok) {
      shouldFocusResultRef.current = true;
      resultHeadingRef.current?.focus();
    }
  }

  function handleRetake() {
    setRoundKey((prev) => prev + 1);
    onRetakeAll();
    setActivePart("mcq");
  }

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label={testsCopy.partNav} className="overflow-x-auto">
        <div className="inline-flex min-w-full items-center gap-2 rounded-2xl bg-mist p-2">
          {TEST_PARTS.map((part) => {
            const isActive = activePart === part.id;
            const isDone = part.partKey ? completedParts.includes(part.partKey) : false;
            return (
              <button
                key={part.id}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => setActivePart(part.id)}
                className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                  isActive
                    ? "bg-azure text-white"
                    : "bg-white text-ink hover:bg-azure/10"
                }`}
              >
                <span>{part.label}</span>
                {isDone ? (
                  <Check
                    aria-hidden
                    className={`size-4 ${isActive ? "text-white" : "text-good"}`}
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>

      {activePart === "mcq" ? (
        <McqTest
          key={`mcq-${roundKey}`}
          questions={questions}
          audioUrl={audioUrl}
          durationMs={durationMs}
          mode={mode}
          onSubmit={onSubmitMcq}
        />
      ) : activePart === "gaps" ? (
        <GapTest
          key={`gaps-${roundKey}`}
          segments={segments}
          gaps={gaps}
          audioUrl={audioUrl}
          mode={mode}
          onSubmit={onSubmitGaps}
        />
      ) : activePart === "dictation" ? (
        <DictationTest
          key={`dictation-${roundKey}`}
          items={dictation}
          segments={dictationSegments}
          audioUrl={audioUrl}
          mode={mode}
          onSubmit={onSubmitDictation}
        />
      ) : activePart === "summary" ? (
        <SummaryTest
          key={`summary-${roundKey}`}
          summary={summary}
          remainingToday={summaryRemainingToday}
          mode={mode}
          onSubmit={onSubmitSummary}
        />
      ) : (
        <ListeningResultView
          result={listeningResult}
          audioUrl={audioUrl}
          mode={mode}
          isFinalizing={isFinalizing}
          finalizeError={finalizeError}
          onFinalize={handleFinalize}
          onStartMcq={() => setActivePart("mcq")}
          onGoShadowing={onGoShadowing}
          onRetake={handleRetake}
          headingRef={resultHeadingRef}
        />
      )}

      {activePart !== "result" && completedParts.length > 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-azure/25 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-medium text-ink">{testsCopy.result.pendingNotice}</p>
          <Button
            tone="blue"
            onClick={handleFinalize}
            disabled={isFinalizing}
            className="w-full shrink-0 active:scale-[0.98] motion-reduce:transform-none sm:w-auto"
          >
            {isFinalizing ? testsCopy.result.finalizing : testsCopy.result.viewResultCta}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
