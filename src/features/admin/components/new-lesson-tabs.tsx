"use client";

import { useState } from "react";
import { adminCopy } from "@/content/admin";
import { BriefForm } from "./brief-form";
import { RealAudioImportForm } from "./real-audio-import-form";

type TabMode = "tts" | "recorded";

const tabBase =
  "inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-semibold transition-colors duration-150 active:scale-[0.97] motion-reduce:transform-none";

export function NewLessonTabs({
  initialTab,
  focusOptions,
  approvedScripts,
  asrFakeEnabled,
}: {
  initialTab: TabMode;
  focusOptions: { id: string; description: string }[];
  approvedScripts: { slug: string; title: string; cefr: string }[];
  asrFakeEnabled: boolean;
}) {
  const [tab, setTab] = useState<TabMode>(initialTab);
  const copy = adminCopy.realAudio.tabs;

  return (
    <div className="flex flex-col gap-6">
      <div role="tablist" aria-label={adminCopy.pipeline.create} className="flex flex-wrap gap-3">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "tts"}
          onClick={() => setTab("tts")}
          className={`${tabBase} ${tab === "tts" ? "bg-ink text-white" : "bg-mist text-ink hover:bg-azure/10"}`}
        >
          {copy.tts}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "recorded"}
          onClick={() => setTab("recorded")}
          className={`${tabBase} ${tab === "recorded" ? "bg-ink text-white" : "bg-mist text-ink hover:bg-azure/10"}`}
        >
          {copy.recorded}
        </button>
      </div>

      {tab === "tts" ? (
        <BriefForm mode="create" focusOptions={focusOptions} />
      ) : (
        <RealAudioImportForm
          focusOptions={focusOptions}
          approvedScripts={approvedScripts}
          asrFakeEnabled={asrFakeEnabled}
        />
      )}
    </div>
  );
}
