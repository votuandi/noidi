import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import { adminCopy } from "@/content/admin";
import type { Issue } from "../tests-state";

const copy = adminCopy.testsTab;
export function RuleBadge({ issues }: { issues: Issue[] }) {
  const errors = issues.filter((i) => i.severity === "error").length, warnings = issues.length - errors;
  const Icon = errors ? CircleAlert : warnings ? TriangleAlert : CircleCheck;
  const tone = errors ? "text-bad" : warnings ? "text-ink-soft" : "text-good";
  return <span className="inline-flex min-h-7 items-center gap-1 rounded-full bg-mist px-2.5 text-xs font-semibold text-ink">
    <Icon aria-hidden className={`size-4 ${tone}`} />{errors ? copy.errors(errors) : warnings ? copy.warnings(warnings) : copy.pass}
  </span>;
}
export function IssueList({ issues }: { issues: Issue[] }) {
  if (!issues.length) return null;
  return <ul className="mt-2 flex flex-col gap-1 text-sm">{issues.map((issue, i) => {
    const Icon = issue.severity === "error" ? CircleAlert : TriangleAlert;
    return <li key={`${issue.code}-${i}`} className={`flex items-start gap-1.5 ${issue.severity === "error" ? "text-bad" : "text-ink-soft"}`}><Icon aria-hidden className="mt-0.5 size-4 shrink-0" />{issue.message}</li>;
  })}</ul>;
}
