"use client";

import { useState, useTransition } from "react";
import { shadowingCopy } from "@/content/shadowing";
import { updateShadowBlindGateAction } from "./actions";

export interface ShadowSettingsCardProps {
  initialRequirePass: boolean;
}

export function ShadowSettingsCard({
  initialRequirePass,
}: ShadowSettingsCardProps) {
  const [requirePass, setRequirePass] = useState(initialRequirePass);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleToggle = () => {
    const previous = requirePass;
    const next = !previous;
    setRequirePass(next);
    setStatusMessage(null);
    setIsError(false);

    startTransition(async () => {
      const res = await updateShadowBlindGateAction(next);
      if (res.ok) {
        setRequirePass(res.requirePass);
        setStatusMessage(shadowingCopy.settings.saved);
        setIsError(false);
      } else {
        setRequirePass(previous);
        setStatusMessage(res.message);
        setIsError(true);
      }
    });
  };

  return (
    <section className="mt-6 flex max-w-xl flex-col gap-5 rounded-3xl bg-mist p-6 sm:p-8">
      <h2 className="font-display text-2xl font-bold text-ink">
        {shadowingCopy.settings.heading}
      </h2>

      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p
            id="shadow-blind-gate-label"
            className="text-base font-semibold text-ink"
          >
            {shadowingCopy.settings.gateLabel}
          </p>
          <p
            id="shadow-blind-gate-desc"
            className="mt-1 text-sm leading-relaxed text-ink-soft"
          >
            {shadowingCopy.settings.gateDescription}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={requirePass}
          aria-labelledby="shadow-blind-gate-label"
          aria-describedby="shadow-blind-gate-desc"
          disabled={isPending}
          onClick={handleToggle}
          className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span
            aria-hidden="true"
            className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
              requirePass ? "bg-azure" : "bg-ink/25"
            }`}
          >
            <span
              className={`inline-block size-5 rounded-full bg-white shadow-sm transition-transform ${
                requirePass ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </span>
        </button>
      </div>

      <p
        role="status"
        aria-live="polite"
        className={`min-h-5 text-sm font-medium ${
          isError ? "text-bad" : "text-good"
        }`}
      >
        {statusMessage ?? ""}
      </p>
    </section>
  );
}
