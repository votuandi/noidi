import type { TestsPart } from "../tests-state";
export type ScriptLock = {
  runId: string; kind: "script"; source: "web" | "cli"; provider: string; model: string;
  effort: string; force: boolean; startedAt: string; heartbeatAt: string;
};
export type ScriptRunEntry = Omit<ScriptLock, "heartbeatAt"> & {
  finishedAt: string; result: "ok" | "failed" | "interrupted";
  errors: number | null; warnings: number | null; inputTokens: number | null;
  outputTokens: number | null; message: string | null; retryable: boolean;
};
export type AudioLock = {
  runId: string; kind: "audio"; source: "web" | "cli"; provider: string;
  voices: Record<string, string>; ratePct: number; turnPauseMs: number; force: boolean;
  startedAt: string; heartbeatAt: string;
};
export type AudioRunEntry = Omit<AudioLock, "heartbeatAt"> & {
  finishedAt: string; result: "ok" | "failed" | "interrupted";
  durationMs: number | null; wpm: number | null; warnings: number | null;
  characters: number | null; message: string | null; retryable: boolean;
};
export type ImportLock = {
  runId: string; kind: "import"; source: "web" | "cli"; provider: string;
  hasScript: boolean; force: boolean; startedAt: string; heartbeatAt: string;
};
export type ImportRunEntry = Omit<ImportLock, "heartbeatAt"> & {
  finishedAt: string; result: "ok" | "failed" | "interrupted";
  durationMs: number | null; wpm: number | null; warnings: number | null;
  lowConfidenceCount: number | null; message: string | null; retryable: boolean;
};
export type AnnotateLock = {
  runId: string; kind: "annotate"; source: "web" | "cli"; provider: string; model: string;
  effort: string; overwriteManual: boolean; startedAt: string; heartbeatAt: string;
};
export type AnnotateRunEntry = Omit<AnnotateLock, "heartbeatAt"> & {
  finishedAt: string; result: "ok" | "failed" | "interrupted"; review: number | null;
  inputTokens: number | null; outputTokens: number | null; message: string | null; retryable: boolean;
};
export type TestsLock = {
  runId: string; kind: "tests"; source: "web" | "cli"; provider: string; model: string;
  effort: string; part: TestsPart | null; overwriteManual: boolean; startedAt: string; heartbeatAt: string;
  force?: never;
};
export type TestsRunEntry = Omit<TestsLock, "heartbeatAt"> & {
  finishedAt: string; result: "ok" | "failed" | "interrupted";
  errors: number | null; warnings: number | null; firstPass: boolean | null;
  inputTokens: number | null; outputTokens: number | null; message: string | null; retryable: boolean;
};
export type RunLock = ScriptLock | AudioLock | ImportLock | AnnotateLock | TestsLock;
export type RunEntry = ScriptRunEntry | AudioRunEntry | ImportRunEntry | AnnotateRunEntry | TestsRunEntry;
export type VoiceOptions = {
  defaultProvider: string;
  providers: { name: string; label: string; hasKey: boolean }[];
  voices: Record<string, { id: string; label: string; gender: "female" | "male" }[]>;
  defaults: { turnPauseMs: number; ratePct: number; pauseRange: [number, number]; rates: number[] };
};
export type Report = {
  errors: number; warnings: number; metrics: Record<string, number | string[]>;
  issues: { level: "error" | "warning"; code: string; message: string; path: string }[];
};
export type PipelineOptions = {
  defaultProvider: string; defaultEffort: string; efforts: string[];
  providers: { name: string; label: string; defaultModel: string; hasKey: boolean }[];
  focus: { id: string; description: string }[];
};
export type BriefInput = {
  topic: string; title: string; situation: string; cefr: "A2" | "B1" | "B2";
  form: "dialogue" | "monologue"; speakers: { name: string; accent: string; role?: string }[];
  focus: string[]; wpm?: number; notes?: string;
};
export type ScriptEdits = {
  lines: { id: string; speaker: string; text: string }[];
  vocab: { term: string; lineId: string }[]; keyPoints: string[];
};
export type PipelineResult<T> = ({ ok: true } & T) | {
  ok: false; error: string; issues?: { message: string }[]; fieldErrors?: Record<string, string>; report?: Report;
};
export type ActionState = {
  status: "idle" | "saved" | "error"; error?: string; issues?: { message: string }[]; fieldErrors?: Record<string, string>;
  values?: Record<string, string | string[]>; report?: Report;
};
