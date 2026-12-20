"use client";

import { Fragment, useMemo, useState, useTransition } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, GripVertical, RotateCcw, Save } from "lucide-react";
import { saveShadowPassages, type SaveShadowPassagesResult } from "../../../app/admin/lessons/[slug]/shadow-passages/actions";
import { Button } from "../../../components/ui/button";
import { adminCopy } from "../../../content/admin";
import type { PlayerSegment } from "../../player/controls";
import {
  autoBuildShadowPassages,
  formatPassageTime,
  movePassageBoundary,
  passageDurationStatus,
  resolveShadowPassages,
  type ShadowPassage,
} from "../../shadowing/passages";
import { StateNotice } from "./state-notice";

const copy = adminCopy.shadowPassages;

type DragPayload = {
  passageIndex: number;
  position: "first" | "last";
};

function passagesKey(passages: readonly ShadowPassage[]): string {
  return JSON.stringify(passages.map((p) => p.segmentIds));
}

export function ShadowPassagesEditor({
  slug,
  source,
  base,
  segments,
  savedPassages,
  canSave,
  disabledReason,
  onSaveAction = saveShadowPassages,
}: {
  slug: string;
  source: "local" | "db";
  base: string;
  segments: PlayerSegment[];
  savedPassages: string[][] | null;
  canSave: boolean;
  disabledReason: string | null;
  onSaveAction?: (input: {
    slug: string;
    source: "local" | "db";
    base: string;
    passages: string[][];
  }) => Promise<SaveShadowPassagesResult>;
}) {
  const initialPassages = useMemo(
    () => resolveShadowPassages(segments, savedPassages),
    [segments, savedPassages],
  );
  const autoPassages = useMemo(() => autoBuildShadowPassages(segments), [segments]);

  const [passages, setPassages] = useState<ShadowPassage[]>(initialPassages);
  const [currentBase, setCurrentBase] = useState<string>(base);
  const [savedSignature, setSavedSignature] = useState<string>(() => passagesKey(initialPassages));
  const [dragState, setDragState] = useState<DragPayload | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const currentSignature = useMemo(() => passagesKey(passages), [passages]);
  const isDirty = currentSignature !== savedSignature;
  const isAuto = currentSignature === passagesKey(autoPassages);

  function handleMoveBoundary(boundaryIndex: number, direction: "push_down" | "pull_up") {
    setFeedback(null);
    setPassages((prev) => movePassageBoundary(prev, boundaryIndex, direction));
  }

  function handleResetAuto() {
    setFeedback(null);
    setPassages(autoPassages);
  }

  function handleSave() {
    if (!canSave || !isDirty || isPending) return;
    setFeedback(null);
    const snapshot = passages.map((p) => p.segmentIds);
    const nextSig = passagesKey(passages);

    startTransition(async () => {
      const result = await onSaveAction({
        slug,
        source,
        base: currentBase,
        passages: snapshot,
      });
      if (!result.ok) {
        setFeedback({ tone: "error", text: result.error });
        return;
      }
      setSavedSignature(nextSig);
      if (result.source === "db") {
        setCurrentBase(String(result.version));
        setFeedback({ tone: "info", text: copy.savedDb(result.version) });
      } else {
        setFeedback({ tone: "info", text: copy.saved });
      }
    });
  }

  function handleDropOnPassage(targetPassageIndex: number) {
    if (!dragState) return;
    if (dragState.position === "last" && targetPassageIndex === dragState.passageIndex + 1) {
      handleMoveBoundary(dragState.passageIndex, "push_down");
    } else if (dragState.position === "first" && targetPassageIndex === dragState.passageIndex - 1) {
      handleMoveBoundary(targetPassageIndex, "pull_up");
    }
    setDragState(null);
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <p className="text-sm text-ink-soft">{copy.description}</p>

      {disabledReason ? <StateNotice tone="error">{disabledReason}</StateNotice> : null}
      {feedback ? <StateNotice tone={feedback.tone}>{feedback.text}</StateNotice> : null}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-white p-4">
        <div className="flex flex-col gap-0.5 text-sm text-ink-soft">
          <span>{copy.dragHint}</span>
          {isDirty ? <span className="font-semibold text-azure">{copy.unsavedHint}</span> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            tone="mist"
            onClick={handleResetAuto}
            disabled={isAuto || isPending}
          >
            <RotateCcw className="size-4" aria-hidden />
            {copy.resetAuto}
          </Button>
          <Button
            tone="blue"
            onClick={handleSave}
            disabled={!canSave || !isDirty || isPending}
          >
            <Save className="size-4" aria-hidden />
            {isPending ? copy.saving : copy.save}
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {passages.map((passage, pIdx) => {
          const status = passageDurationStatus(passage.durationMs);
          const seconds = Math.round(passage.durationMs / 1000);
          const canReceiveDrop =
            dragState !== null &&
            ((dragState.position === "last" && pIdx === dragState.passageIndex + 1) ||
              (dragState.position === "first" && pIdx === dragState.passageIndex - 1));

          return (
            <Fragment key={`${pIdx}-${passage.segmentIds.join("-")}`}>
              <section
                aria-label={copy.passageTitle(pIdx + 1, passages.length)}
                onDragOver={(e) => {
                  if (canReceiveDrop) e.preventDefault();
                }}
                onDrop={(e) => {
                  if (!canReceiveDrop) return;
                  e.preventDefault();
                  handleDropOnPassage(pIdx);
                }}
                className={`rounded-2xl border bg-white p-5 transition-colors ${
                  canReceiveDrop ? "border-azure bg-mist/40" : "border-ink/10"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-ink">
                    {copy.passageTitle(pIdx + 1, passages.length)}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-sm text-ink-soft tabular-nums">
                    <span className="rounded-full bg-mist px-3 py-1 font-semibold text-ink">
                      {copy.timeRange(
                        formatPassageTime(passage.startMs),
                        formatPassageTime(passage.endMs),
                        seconds,
                      )}
                    </span>
                    <span className="rounded-full bg-mist/70 px-3 py-1">
                      {copy.sentenceCount(passage.segments.length)}
                    </span>
                  </div>
                </div>

                {status !== "ok" ? (
                  <div
                    role="status"
                    className="mt-3 flex items-start gap-2 rounded-xl bg-warn/10 px-3 py-2 text-sm font-medium text-warn"
                  >
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>{status === "short" ? copy.warningShort : copy.warningLong}</span>
                  </div>
                ) : null}

                <ol className="mt-4 flex flex-col gap-2">
                  {passage.segments.map((seg, sIdx) => {
                    const isFirst = sIdx === 0 && pIdx > 0 && passage.segments.length >= 2;
                    const isLast =
                      sIdx === passage.segments.length - 1 &&
                      pIdx < passages.length - 1 &&
                      passage.segments.length >= 2;
                    const draggable = isFirst || isLast;

                    return (
                      <li
                        key={seg.id}
                        draggable={draggable}
                        onDragStart={() => {
                          if (isLast) setDragState({ passageIndex: pIdx, position: "last" });
                          else if (isFirst) setDragState({ passageIndex: pIdx, position: "first" });
                        }}
                        onDragEnd={() => setDragState(null)}
                        className={`flex items-start gap-3 rounded-xl border border-ink/10 bg-mist/30 p-3 ${
                          draggable ? "cursor-grab active:cursor-grabbing" : ""
                        }`}
                      >
                        {draggable ? (
                          <GripVertical
                            className="mt-1 size-4 shrink-0 text-ink-soft"
                            aria-hidden
                          />
                        ) : (
                          <span className="mt-1 size-4 shrink-0" aria-hidden />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-ink-soft tabular-nums">
                            <span>{seg.id}</span>
                            <span aria-hidden>·</span>
                            <span>{seg.speakerLabel}</span>
                            <span aria-hidden>·</span>
                            <span>
                              {formatPassageTime(seg.startMs)} – {formatPassageTime(seg.endMs)}
                            </span>
                          </div>
                          <p lang="en" className="mt-1 text-base leading-relaxed text-ink">
                            {seg.text}
                          </p>
                          {seg.vi ? (
                            <p className="mt-0.5 text-sm text-ink-soft">{seg.vi}</p>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>

              {pIdx < passages.length - 1 ? (
                <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-dashed border-azure/30 bg-mist/60 px-4 py-3">
                  <Button
                    tone="outlineInk"
                    className="min-h-11 px-4 text-sm"
                    disabled={passage.segments.length < 2 || isPending}
                    onClick={() => handleMoveBoundary(pIdx, "push_down")}
                  >
                    <ArrowDown className="size-4" aria-hidden />
                    {copy.pushDown}
                  </Button>
                  <Button
                    tone="outlineInk"
                    className="min-h-11 px-4 text-sm"
                    disabled={passages[pIdx + 1].segments.length < 2 || isPending}
                    onClick={() => handleMoveBoundary(pIdx, "pull_up")}
                  >
                    <ArrowUp className="size-4" aria-hidden />
                    {copy.pullUp}
                  </Button>
                </div>
              ) : null}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
