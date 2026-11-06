import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFile, mkdir, open, readFile, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { pipelineEnv, pipelinePrefix, UV_MISSING } from "./run";
import type { RunEntry, RunLock } from "./types";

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
  return { runId: lock.runId ?? "unknown", kind: "script", source: lock.source ?? "web",
    provider: lock.provider ?? "", model: lock.model ?? "", effort: lock.effort ?? "medium", force: lock.force ?? false,
    startedAt: lock.startedAt ?? now.toISOString(), finishedAt: now.toISOString(), result,
    errors: null, warnings: null, inputTokens: null, outputTokens: null, message, retryable: result === "interrupted" };
}
function isEntry(value: unknown): value is RunEntry {
  if (!value || typeof value !== "object") return false;
  const row = value as RunEntry;
  return typeof row.runId === "string" && typeof row.startedAt === "string" &&
    ["ok", "failed", "interrupted"].includes(row.result) && typeof row.provider === "string" && typeof row.model === "string";
}
export async function readRunState(root: string, slug: string, now = new Date()): Promise<{ active: RunLock | null; history: RunEntry[] }> {
  const folder = path.join(root, slug, ".pipeline");
  const [lock, text] = await Promise.all([readLock(path.join(folder, "lock.json")), readFile(path.join(folder, "runs.jsonl"), "utf8").catch(() => "")]);
  const history: RunEntry[] = [];
  for (const line of text.split(/\r?\n/).reverse()) {
    try { const value: unknown = JSON.parse(line); if (isEntry(value)) history.push(value); } catch { /* bỏ dòng hỏng */ }
  }
  if (lock && stale(lock, now)) history.unshift(entry(lock, now, "interrupted", INTERRUPTED));
  return { active: lock && !stale(lock, now) ? lock as RunLock : null, history: history.slice(0, 10) };
}

export async function startScriptRun(root: string, slug: string, p: { provider: string; model: string; effort: string; force: boolean }): Promise<{ ok: true } | { ok: false; error: string }> {
  const folder = path.join(root, slug, ".pipeline");
  await mkdir(folder, { recursive: true });
  const file = path.join(folder, "lock.json"), log = path.join(folder, "runs.jsonl");
  const now = new Date(), old = await readLock(file);
  if (old) {
    if (!stale(old, now)) return { ok: false, error: LOCKED };
    await appendFile(log, JSON.stringify(entry(old, now, "interrupted", INTERRUPTED)) + "\n", "utf8");
    await unlink(file).catch((error: NodeJS.ErrnoException) => { if (error.code !== "ENOENT") throw error; });
  }
  const lock: RunLock = { ...p, runId: randomUUID(), kind: "script", source: "web", startedAt: now.toISOString(), heartbeatAt: now.toISOString() };
  let handle;
  try { handle = await open(file, "wx"); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return { ok: false, error: LOCKED };
    throw error;
  }
  try { await handle.writeFile(JSON.stringify(lock), "utf8"); } finally { await handle.close(); }
  try {
    const child = spawn("uv", [...pipelinePrefix(), "script", slug, "--root", root, "--provider", p.provider,
      "--model", p.model, "--effort", p.effort, ...(p.force ? ["--force"] : []), "--run-id", lock.runId],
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
