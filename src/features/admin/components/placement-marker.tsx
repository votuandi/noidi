"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { placementCopy } from "@/content/placement";
import { PLACEMENT_BANDS, type PlacementBand } from "@/features/placement/config";
import type { AdminPlacementItem } from "@/features/placement/data";
import {
  deletePlacementItemAction,
  savePlacementItemAction,
} from "@/app/admin/placement/actions";
import { Button } from "@/components/ui/button";

const copy = placementCopy.admin;

export type PlacementMarkerSegment = {
  id: string;
  speaker: string;
  text: string;
};

export function PlacementMarker({
  lessonId,
  segments,
  allPlacementItems,
}: {
  lessonId: string;
  segments: readonly PlacementMarkerSegment[];
  allPlacementItems: readonly AdminPlacementItem[];
}) {
  const [items, setItems] = useState<AdminPlacementItem[]>([...allPlacementItems]);
  const [segmentId, setSegmentId] = useState<string>(segments[0]?.id ?? "");
  const [band, setBand] = useState<PlacementBand>("B1");
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", "", ""]);
  const [answerIndex, setAnswerIndex] = useState<number>(0);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const lessonItems = items.filter((item) => item.lessonId === lessonId);
  const existingForBand = items.find((item) => item.band === band);
  const replacesOtherLesson =
    existingForBand !== undefined && existingForBand.lessonId !== lessonId;

  if (segments.length === 0) {
    return <p className="text-sm text-ink-soft">{copy.noSegmentsNote}</p>;
  }

  function handleOptionChange(idx: number, value: string) {
    setOptions((prev) => prev.map((item, i) => (i === idx ? value : item)));
  }

  function handleAddOption() {
    setOptions((prev) => (prev.length < 4 ? [...prev, ""] : prev));
  }

  function handleRemoveOption(idx: number) {
    setOptions((prev) => {
      if (prev.length <= 2) return prev;
      const next = prev.filter((_, i) => i !== idx);
      if (answerIndex >= next.length) {
        setAnswerIndex(next.length - 1);
      } else if (answerIndex > idx) {
        setAnswerIndex((curr) => Math.max(0, curr - 1));
      }
      return next;
    });
  }

  function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    startTransition(async () => {
      const res = await savePlacementItemAction({
        band,
        lessonId,
        segmentId,
        question,
        options,
        answerIndex,
      });
      if (!res.ok) {
        setNotice({ tone: "error", text: res.error });
        return;
      }

      const seg = segments.find((s) => s.id === segmentId);
      const saved: AdminPlacementItem = {
        id: existingForBand?.id ?? `local-${band}`,
        band,
        lessonId,
        lessonSlug: existingForBand?.lessonSlug ?? "",
        lessonTitle: existingForBand?.lessonTitle ?? "",
        lessonStatus: existingForBand?.lessonStatus ?? "draft",
        lessonVersion: existingForBand?.lessonVersion ?? 1,
        segmentId,
        segmentText: seg?.text ?? null,
        question: question.trim(),
        options: options.map((o) => o.trim()),
        answerIndex,
        updatedAt: new Date().toISOString(),
      };
      setItems((prev) => [...prev.filter((item) => item.band !== band), saved]);
      setNotice({ tone: "ok", text: copy.savedMarkerNotice });
    });
  }

  function handleRemoveBand(targetBand: PlacementBand) {
    setNotice(null);
    startTransition(async () => {
      const res = await deletePlacementItemAction({ band: targetBand });
      if (!res.ok) {
        setNotice({ tone: "error", text: res.error });
        return;
      }
      setItems((prev) => prev.filter((item) => item.band !== targetBand));
      setNotice({ tone: "ok", text: copy.removedMarkerNotice });
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold text-ink">{copy.markerAssignedHeading}</p>
        {lessonItems.length === 0 ? (
          <p className="text-sm text-ink-soft">{copy.markerEmpty}</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {lessonItems.map((item) => (
              <li
                key={item.band}
                className="inline-flex items-center gap-1 rounded-full bg-mist py-0.5 pr-1 pl-3.5 text-sm font-semibold text-ink"
              >
                <span>
                  {item.band} · {item.segmentId}
                </span>
                <button
                  type="button"
                  onClick={() => handleRemoveBand(item.band)}
                  disabled={isPending}
                  aria-label={`${copy.removeButton} ${item.band}`}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-ink-soft hover:bg-ink/10 hover:text-ink disabled:opacity-50"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form onSubmit={handleSave} className="flex flex-col gap-4 rounded-2xl border border-ink/10 bg-white p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink">
            <span>{copy.segmentLabel}</span>
            <select
              value={segmentId}
              onChange={(e) => setSegmentId(e.target.value)}
              className="min-h-11 rounded-xl border border-ink/20 bg-white px-3 text-sm font-normal text-ink"
            >
              {segments.map((seg) => (
                <option key={seg.id} value={seg.id}>
                  {seg.id} — {seg.text.slice(0, 60)}
                  {seg.text.length > 60 ? "…" : ""}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink">
            <span>{copy.bandLabel}</span>
            <select
              value={band}
              onChange={(e) => setBand(e.target.value as PlacementBand)}
              className="min-h-11 rounded-xl border border-ink/20 bg-white px-3 text-sm font-normal text-ink"
            >
              {PLACEMENT_BANDS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            {replacesOtherLesson && existingForBand ? (
              <span className="text-xs font-normal text-warn">
                {copy.bandReplaceNote(existingForBand.lessonTitle)}
              </span>
            ) : null}
          </label>
        </div>

        <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink">
          <span>{copy.questionLabel}</span>
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={copy.questionPlaceholder}
            maxLength={300}
            required
            className="min-h-11 rounded-xl border border-ink/20 bg-white px-3 text-sm font-normal text-ink"
          />
        </label>

        <fieldset className="flex flex-col gap-2.5">
          <legend className="text-sm font-semibold text-ink">{copy.optionsLabel}</legend>
          {options.map((opt, idx) => (
            <div key={idx} className="flex items-center gap-2.5">
              <input
                type="radio"
                name="placement-correct-option"
                checked={answerIndex === idx}
                onChange={() => setAnswerIndex(idx)}
                aria-label={`Đáp án đúng là lựa chọn ${idx + 1}`}
                className="size-5 shrink-0 accent-azure"
              />
              <input
                type="text"
                value={opt}
                onChange={(e) => handleOptionChange(idx, e.target.value)}
                placeholder={copy.optionPlaceholder(idx)}
                maxLength={200}
                required
                className="min-h-11 flex-1 rounded-xl border border-ink/20 bg-white px-3 text-sm text-ink"
              />
              {options.length > 2 ? (
                <button
                  type="button"
                  onClick={() => handleRemoveOption(idx)}
                  aria-label={`${copy.removeOptionButton} ${idx + 1}`}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-ink/15 text-ink-soft hover:bg-mist hover:text-ink"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              ) : null}
            </div>
          ))}

          {options.length < 4 ? (
            <div>
              <button
                type="button"
                onClick={handleAddOption}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink/15 px-4 text-sm font-semibold text-ink hover:bg-mist"
              >
                <Plus className="size-4" aria-hidden />
                {copy.addOptionButton}
              </button>
            </div>
          ) : null}
        </fieldset>

        <div className="flex flex-wrap items-center gap-4 pt-1">
          <Button
            type="submit"
            tone="blue"
            disabled={isPending}
            className="min-h-13 rounded-full"
          >
            {isPending ? copy.savingMarkerButton : copy.saveMarkerButton}
          </Button>
          {notice ? (
            <p
              role={notice.tone === "error" ? "alert" : "status"}
              className={`text-sm font-medium ${notice.tone === "error" ? "text-bad" : "text-good"}`}
            >
              {notice.text}
            </p>
          ) : null}
        </div>
      </form>
    </div>
  );
}
