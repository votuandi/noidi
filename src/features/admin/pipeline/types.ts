export type RunLock = {
  runId: string; kind: "script"; source: "web" | "cli"; provider: string; model: string;
  effort: string; force: boolean; startedAt: string; heartbeatAt: string;
};
export type RunEntry = Omit<RunLock, "heartbeatAt"> & {
  finishedAt: string; result: "ok" | "failed" | "interrupted";
  errors: number | null; warnings: number | null; inputTokens: number | null;
  outputTokens: number | null; message: string | null; retryable: boolean;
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
  ok: false; error: string; fieldErrors?: Record<string, string>; report?: Report;
};
export type ActionState = {
  status: "idle" | "saved" | "error"; error?: string; fieldErrors?: Record<string, string>;
  values?: Record<string, string | string[]>; report?: Report;
};
