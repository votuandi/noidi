import { CircleCheck, CircleX, FileText, PencilLine, TriangleAlert } from "lucide-react";
import { adminCopy } from "@/content/admin";
import type { ProductionLessonSummary } from "../content-dir";
import type { AudioState } from "../audio-state";

const appearance = {
  missing: { icon: FileText, color: "text-ink-soft" },
  draft: { icon: PencilLine, color: "text-azure" },
  modified: { icon: TriangleAlert, color: "text-warn" },
  approved: { icon: CircleCheck, color: "text-good" },
  invalid: { icon: CircleX, color: "text-bad" },
};
type State = ProductionLessonSummary["script"];
function Badge({ state, label }: { state: State; label: string }) {
  const { icon: Icon, color } = appearance[state];
  return <span className="inline-flex min-h-7 items-center gap-1.5 rounded-full bg-mist px-3 text-sm font-medium text-ink"><Icon aria-hidden className={`size-4 shrink-0 ${color}`} />{label}</span>;
}
export function ScriptBadge({ state }: { state: State }) {
  return <Badge state={state} label={adminCopy.scriptBadges[state]} />;
}
export function StepBadge({ state }: { state: State }) {
  return <Badge state={state} label={adminCopy.stepBadges[state]} />;
}
export function AudioBadge({ state }: { state: AudioState }) {
  return <Badge state={state === "stale" ? "modified" : state} label={adminCopy.audioBadges[state]} />;
}

export function CaptionsBadge({ state }: { state: import("../annotation-state").AnnotationState }) {
  return <Badge state={state === "stale" ? "modified" : state} label={adminCopy.captionsBadges[state]} />;
}
