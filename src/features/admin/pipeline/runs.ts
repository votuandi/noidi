import type { TestsPart } from "../tests-state";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFile, mkdir, open, readFile, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { pipelineEnv, pipelinePrefix, UV_MISSING } from "./run";
import type { AnnotateLock, AudioLock, ImportLock, RunEntry, RunLock, ScriptLock, TestsLock } from "./types";

const LOCKED = "Bài đang chạy một lượt khác; chờ xong rồi thử lại.";
const INTERRUPTED = "Lượt chạy bị gián đoạn (tiến trình dừng giữa chừng).";
const stale = (lock: Partial<RunLock>, now: Date) => !Number.isFinite(Date.parse(lock.heartbeatAt ?? "")) || now.getTime() - Date.parse(lock.heartbeatAt!) >= 60_000;
async function readLock(file: string): Promise<Partial<RunLock> | null> {
  try {
    const value = JSON.parse(await readFile(file, "utf8"));
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    // File vừa tạo bằng "wx" có thể còn rỗng: tuổi của file thay cho heartbeat.
    try { return { heartbeatAt: (await stat(file)).mtime.toISOString() }; } catch { return null; }
  }
}
function entry(lock: Partial<RunLock>, now: Date, result: RunEntry["result"], message: string): RunEntry {
  if (lock.kind === "tests") return { runId: lock.runId ?? "unknown", kind: "tests", source: lock.source ?? "web",
    provider: lock.provider ?? "", model: lock.model ?? "", effort: lock.effort ?? "medium", part: lock.part ?? null,
    overwriteManual: lock.overwriteManual ?? false, startedAt: lock.startedAt ?? now.toISOString(), finishedAt: now.toISOString(), result,
    errors: null, warnings: null, firstPass: null, inputTokens: null, outputTokens: null, message, retryable: result === "interrupted" };
  if (lock.kind === "annotate") return { runId: lock.runId ?? "unknown", kind: "annotate", source: lock.source ?? "web",
    provider: lock.provider ?? "", model: lock.model ?? "", effort: lock.effort ?? "medium", overwriteManual: lock.overwriteManual ?? false,
    startedAt: lock.startedAt ?? now.toISOString(), finishedAt: now.toISOString(), result,
    review: null, inputTokens: null, outputTokens: null, message, retryable: result === "interrupted" };
  if (lock.kind === "import") return { runId: lock.runId ?? "unknown", kind: "import", source: lock.source ?? "web",
    provider: lock.provider ?? "", hasScript: lock.hasScript ?? false, force: lock.force ?? false,
    startedAt: lock.startedAt ?? now.toISOString(), finishedAt: now.toISOString(), result,
    durationMs: null, wpm: null, warnings: null, lowConfidenceCount: null, message, retryable: result === "interrupted" };
  if (lock.kind === "audio") return { runId: lock.runId ?? "unknown", kind: "audio", source: lock.source ?? "web",
    provider: lock.provider ?? "", voices: lock.voices ?? {}, ratePct: lock.ratePct ?? 0, turnPauseMs: lock.turnPauseMs ?? 400,
    force: lock.force ?? false, startedAt: lock.startedAt ?? now.toISOString(), finishedAt: now.toISOString(), result,
    durationMs: null, wpm: null, warnings: null, characters: null, message, retryable: result === "interrupted" };
  const script = lock as Partial<ScriptLock>;
  return { runId: lock.runId ?? "unknown", kind: "script", source: lock.source ?? "web",
    provider: lock.provider ?? "", model: script.model ?? "", effort: script.effort ?? "medium", force: script.force ?? false,
    startedAt: lock.startedAt ?? now.toISOString(), finishedAt: now.toISOString(), result,
    errors: null, warnings: null, inputTokens: null, outputTokens: null, message, retryable: result === "interrupted" };
}
function isEntry(value: unknown): value is RunEntry {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.runId === "string" && typeof row.startedAt === "string" &&
    typeof row.result === "string" && ["ok", "failed", "interrupted"].includes(row.result) && typeof row.provider === "string" &&
    (row.kind === "import" ? typeof row.hasScript === "boolean"
      : row.kind === "audio" ? !!row.voices && typeof row.voices === "object" && !Array.isArray(row.voices) && Object.values(row.voices).every((v) => typeof v === "string")
      : (row.kind === "script" || row.kind === "annotate" || row.kind === "tests" || row.kind === undefined) && typeof row.model === "string");
}
export async function readRunState(root: string, slug: string, kind: RunLock["kind"] = "script", now = new Date()): Promise<{ active: RunLock | null; history: RunEntry[] }> {
  const folder = path.join(root, slug, ".pipeline");
  const [lock, text] = await Promise.all([readLock(path.join(folder, "lock.json")), readFile(path.join(folder, "runs.jsonl"), "utf8").catch(() => "")]);
  const history: RunEntry[] = [];
  for (const line of text.split(/\r?\n/).reverse()) {
    try { const value: unknown = JSON.parse(line); if (isEntry(value)) history.push(value.kind === "audio" || value.kind === "import" || value.kind === "annotate" || value.kind === "tests" ? value : { ...value, kind: "script" }); } catch { /* bỏ dòng hỏng */ }
  }
  if (lock && stale(lock, now)) history.unshift(entry(lock, now, "interrupted", INTERRUPTED));
  return { active: lock && !stale(lock, now) ? { ...lock, kind: lock.kind ?? "script" } as RunLock : null,
    history: history.filter((run) => run.kind === kind).slice(0, 10) };
}

type NewScriptLock = Omit<ScriptLock, "runId" | "source" | "startedAt" | "heartbeatAt">;
type NewAudioLock = Omit<AudioLock, "runId" | "source" | "startedAt" | "heartbeatAt">;
type NewImportLock = Omit<ImportLock, "runId" | "source" | "startedAt" | "heartbeatAt">;
export async function startPipelineRun(root: string, slug: string, p: NewScriptLock | NewAudioLock | NewImportLock | Omit<TestsLock, "runId" | "source" | "startedAt" | "heartbeatAt"> | Omit<AnnotateLock, "runId" | "source" | "startedAt" | "heartbeatAt">, args: string[]): Promise<{ ok: true } | { ok: false; error: string }> {
  const folder = path.join(root, slug, ".pipeline");
  await mkdir(folder, { recursive: true });
  const file = path.join(folder, "lock.json"), log = path.join(folder, "runs.jsonl");
  const now = new Date(), old = await readLock(file);
  if (old) {
    if (!stale(old, now)) return { ok: false, error: LOCKED };
    await appendFile(log, JSON.stringify(entry(old, now, "interrupted", INTERRUPTED)) + "\n", "utf8");
    await unlink(file).catch((error: NodeJS.ErrnoException) => { if (error.code !== "ENOENT") throw error; });
  }
  const lock: RunLock = { ...p, runId: randomUUID(), source: "web", startedAt: now.toISOString(), heartbeatAt: now.toISOString() };
  let handle;
  try { handle = await open(file, "wx"); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return { ok: false, error: LOCKED };
    throw error;
  }
  try { await handle.writeFile(JSON.stringify(lock), "utf8"); } finally { await handle.close(); }
  try {
    const child = spawn("uv", [...pipelinePrefix(), ...args, "--run-id", lock.runId],
    { detached: true, stdio: "ignore", windowsHide: true, cwd: process.cwd(), env: pipelineEnv() });
    await new Promise<void>((resolve, reject) => { child.once("spawn", resolve); child.once("error", reject); });
    child.unref();
    return { ok: true };
  } catch {
    await unlink(file);
    await appendFile(log, JSON.stringify(entry(lock, new Date(), "failed", UV_MISSING)) + "\n", "utf8");
    return { ok: false, error: UV_MISSING };
  }
}

export function startScriptRun(root: string, slug: string, p: { provider: string; model: string; effort: string; force: boolean }) {
  return startPipelineRun(root, slug, { ...p, kind: "script" }, ["script", slug, "--root", root, "--provider", p.provider,
    "--model", p.model, "--effort", p.effort, ...(p.force ? ["--force"] : [])]);
}
export function startAudioRun(root: string, slug: string, p: { provider: string; voices: Record<string, string>; ratePct: number; turnPauseMs: number; force: boolean }) {
  return startPipelineRun(root, slug, { ...p, kind: "audio" }, ["audio", slug, "--root", root, "--provider", p.provider,
    ...Object.entries(p.voices).flatMap(([s, v]) => ["--voice", `${s}=${v}`]), "--pause-ms", String(p.turnPauseMs),
    "--rate", String(p.ratePct), ...(p.force ? ["--force"] : [])]);
}

export function startImportRun(
  root: string,
  slug: string,
  p: { provider: string; hasScript: boolean; force: boolean },
  extraArgs: string[],
) {
  return startPipelineRun(
    root,
    slug,
    { ...p, kind: "import" },
    [
      "import",
      ...extraArgs,
      "--root",
      root,
      "--slug",
      slug,
      "--provider",
      p.provider,
      ...(p.force ? ["--force"] : []),
    ],
  );
}

export function startAnnotateRun(root: string, slug: string, p: { provider: string; model: string; effort: string; overwriteManual: boolean }) {
  return startPipelineRun(root, slug, { ...p, kind: "annotate" }, ["annotate", slug, "--root", root, "--provider", p.provider,
    "--model", p.model, "--effort", p.effort, ...(p.overwriteManual ? ["--overwrite-manual"] : [])]);
}

export function startTestsRun(root: string, slug: string, p: { provider: string; model: string; effort: string; part: TestsPart | null; overwriteManual: boolean }) {
  return startPipelineRun(root, slug, { ...p, kind: "tests" }, ["tests", slug, "--root", root, "--provider", p.provider,
    "--model", p.model, "--effort", p.effort, ...(p.part ? ["--part", p.part] : []), ...(p.overwriteManual ? ["--overwrite-manual"] : [])]);
}
