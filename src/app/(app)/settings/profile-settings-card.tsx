"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { GOAL_LABELS, placementCopy } from "@/content/placement";
import {
  CEFR_LEVELS,
  LEARNING_GOALS,
  type CefrLevel,
  type LearningGoal,
} from "@/features/placement/config";
import { Button } from "@/components/ui/button";
import { updateLearningProfileAction } from "./actions";

const copy = placementCopy.settings;

export function LearningProfileCard({
  initial,
}: {
  initial: {
    listenLevel: CefrLevel;
    speakLevel: CefrLevel;
    goal: LearningGoal | null;
  };
}) {
  const [listenLevel, setListenLevel] = useState<CefrLevel>(initial.listenLevel);
  const [speakLevel, setSpeakLevel] = useState<CefrLevel>(initial.speakLevel);
  const [goal, setGoal] = useState<LearningGoal | null>(initial.goal);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    startTransition(async () => {
      const res = await updateLearningProfileAction({
        listenLevel,
        speakLevel,
        goal,
      });
      if (!res.ok) {
        setNotice({ tone: "error", text: res.message });
        return;
      }
      setNotice({ tone: "ok", text: res.message });
    });
  }

  return (
    <section className="mt-8 flex max-w-xl flex-col gap-6 rounded-3xl bg-mist p-6 sm:p-8">
      <div>
        <h2 className="font-display text-2xl font-bold text-ink">{copy.title}</h2>
        <p className="mt-1 text-sm text-ink-soft">{copy.description}</p>
      </div>

      <form onSubmit={handleSave} className="flex flex-col gap-5">
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold text-ink">{copy.listenLevelLabel}</legend>
          <div className="flex flex-wrap gap-2.5">
            {CEFR_LEVELS.map((lvl) => {
              const selected = listenLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setListenLevel(lvl)}
                  aria-pressed={selected}
                  className={`min-h-11 rounded-full border-2 px-5 text-sm font-semibold transition-colors ${
                    selected
                      ? "border-azure bg-azure text-white"
                      : "border-ink/15 bg-white text-ink hover:border-azure/40"
                  }`}
                >
                  {lvl}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold text-ink">{copy.speakLevelLabel}</legend>
          <div className="flex flex-wrap gap-2.5">
            {CEFR_LEVELS.map((lvl) => {
              const selected = speakLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setSpeakLevel(lvl)}
                  aria-pressed={selected}
                  className={`min-h-11 rounded-full border-2 px-5 text-sm font-semibold transition-colors ${
                    selected
                      ? "border-azure bg-azure text-white"
                      : "border-ink/15 bg-white text-ink hover:border-azure/40"
                  }`}
                >
                  {lvl}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold text-ink">{copy.goalLabel}</legend>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {LEARNING_GOALS.map((g) => {
              const selected = goal === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGoal(g)}
                  aria-pressed={selected}
                  className={`min-h-11 rounded-2xl border-2 px-4 py-3 text-left text-sm font-semibold transition-colors ${
                    selected
                      ? "border-azure bg-white text-azure"
                      : "border-ink/10 bg-white text-ink hover:border-azure/40"
                  }`}
                >
                  {GOAL_LABELS[g].label}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <Button type="submit" tone="blue" disabled={isPending}>
            {isPending ? copy.savingButton : copy.saveButton}
          </Button>
          <Link
            href="/onboarding"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-azure hover:underline"
          >
            {copy.retakeLink}
          </Link>
        </div>

        {notice ? (
          <p
            role={notice.tone === "error" ? "alert" : "status"}
            className={`text-sm font-medium ${notice.tone === "error" ? "text-bad" : "text-good"}`}
          >
            {notice.text}
          </p>
        ) : null}
      </form>
    </section>
  );
}
