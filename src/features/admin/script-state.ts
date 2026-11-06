import { createHash } from "node:crypto";
export type ScriptState = "draft" | "approved" | "modified";

function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, item]) => [key, sorted(item)]),
    );
  }
  return value;
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(sorted(value));
}

export function scriptContentHash(script: Record<string, unknown>): string {
  const content = Object.fromEntries(Object.entries(script).filter(([key]) => key !== "status" && key !== "approval"));
  return createHash("sha256").update(canonicalJson(content), "utf8").digest("hex");
}

export function scriptState(script: Record<string, unknown>): ScriptState {
  if (script.status !== "approved") return "draft";
  const approval = script.approval;
  return approval !== null && typeof approval === "object" && "sha256" in approval && approval.sha256 === scriptContentHash(script)
    ? "approved" : "modified";
}
