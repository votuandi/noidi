import { adminCopy } from "@/content/admin";
import type { BriefView } from "../content-dir";
import { StateNotice } from "./state-notice";

export function Brief({ brief }: { brief: BriefView | null }) {
  if (!brief) return <StateNotice tone="error">{adminCopy.briefError}</StateNotice>;
  return <dl className="grid gap-4 rounded-3xl bg-mist p-5 sm:grid-cols-[10rem_1fr] sm:p-8">
    <dt className="text-sm font-semibold text-ink-soft">{adminCopy.topic}</dt><dd className="text-base text-ink">{brief.topic}</dd>
    <dt className="text-sm font-semibold text-ink-soft">{adminCopy.columns.cefr}</dt><dd className="text-base text-ink">{brief.cefr}</dd>
    <dt className="text-sm font-semibold text-ink-soft">{adminCopy.situation}</dt><dd lang="en" className="text-base text-ink">{brief.situation}</dd>
    <dt className="text-sm font-semibold text-ink-soft">{adminCopy.speakers}</dt>
    <dd className="text-base text-ink">{brief.speakers.map((speaker) => <p key={speaker.id}>{speaker.name}{" — "}<span lang="en">{speaker.role}</span>{adminCopy.separator}{speaker.accent}</p>)}</dd>
    <dt className="text-sm font-semibold text-ink-soft">{adminCopy.pronunciation}</dt><dd className="text-base text-ink">{brief.focus.join(", ")}</dd>
  </dl>;
}

