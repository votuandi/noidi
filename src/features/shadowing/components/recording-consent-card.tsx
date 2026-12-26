"use client";

import { useState, type RefObject } from "react";
import Link from "next/link";
import { Button } from "../../../components/ui/button";
import { privacyCopy } from "../../../content/privacy";
import type { RetentionDays } from "../../../lib/privacy/retention";
import { saveRetentionDays } from "../../privacy/client";
import { RetentionOptions } from "../../privacy/retention-options";
import { StateNotice } from "../../admin/components/state-notice";

const copy = privacyCopy.consent;

export function RecordingConsentCard({ initialRetentionDays, nudge = false, headingRef, onSaved }: {
  initialRetentionDays: RetentionDays;
  /** Người học vừa bấm bắt đầu luyện khi chưa xác nhận. */
  nudge?: boolean;
  headingRef?: RefObject<HTMLHeadingElement | null>;
  onSaved: () => void;
}) {
  const [days, setDays] = useState(initialRetentionDays);
  const [status, setStatus] = useState<"idle" | "saving" | "error">("idle");

  const confirm = async () => {
    setStatus("saving");
    if (await saveRetentionDays(days)) onSaved();
    else setStatus("error");
  };

  return (
    <section aria-labelledby="recording-consent-heading" className="flex flex-col gap-4 rounded-2xl border border-azure/25 bg-white p-5">
      <h3 ref={headingRef} id="recording-consent-heading" tabIndex={-1} className="font-display text-lg font-bold text-ink">
        {copy.heading}
      </h3>
      <p className="text-sm leading-relaxed text-ink-soft">{copy.description}</p>
      {nudge ? <StateNotice>{copy.nudge}</StateNotice> : null}
      <RetentionOptions name="recording-consent-days" variant="consent" value={days} onChange={setDays} disabled={status === "saving"} />
      {status === "error" ? <StateNotice tone="error">{copy.saveError}</StateNotice> : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-6">
        <Button tone="blue" disabled={status === "saving"} onClick={() => void confirm()}>
          {status === "saving" ? privacyCopy.settings.saving : copy.confirm}
        </Button>
        <Link href="/privacy" className="inline-flex min-h-11 items-center text-sm font-semibold text-azure hover:text-azure-deep">
          {privacyCopy.readPolicy}
        </Link>
      </div>
    </section>
  );
}
