import { execFile } from "node:child_process";
import path from "node:path";
import { isValidSlug, resolveContentRoot } from "../content-dir";
import type { PipelineOptions, PipelineResult, VoiceOptions } from "./types";

export const MODEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/;
export const VOICE_PATTERN = /^[a-z]{2}-[A-Z]{2}-[A-Za-z]+Neural$/;
export const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export const UV_MISSING = "Không chạy được pipeline: kiểm tra uv đã cài và có trong PATH.";
const UNREADABLE = "Pipeline trả kết quả không đọc được. Thử chạy lệnh trong terminal để xem lỗi.";
export const pipelineEnv = () => ({ ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" });
export const pipelinePrefix = () => ["--directory", path.resolve(process.cwd(), "pipeline"), "run", "lesson"];
export const contentRoot = () => resolveContentRoot(process.env.NOIDI_CONTENT_DIR, process.cwd());
export const isCreatableSlug = (slug: string) => isValidSlug(slug) && slug !== "new";

export function runPipeline<T>(args: string[], input?: unknown): Promise<PipelineResult<T>> {
  return new Promise((resolve) => {
    const child = execFile("uv", [...pipelinePrefix(), ...args], {
      cwd: process.cwd(), windowsHide: true, timeout: 60_000, maxBuffer: 1_048_576,
      encoding: "utf8", env: pipelineEnv(),
    }, (error, stdout) => {
      if (error && "code" in error && error.code === "ENOENT") return resolve({ ok: false, error: UV_MISSING });
      if (error && "killed" in error && error.killed) return resolve({ ok: false, error: UNREADABLE });
      try {
        const last = stdout.replace(/\r/g, "").split("\n").filter((line) => line.trim()).at(-1);
        const value: unknown = JSON.parse(last ?? "");
        if (!value || typeof value !== "object" || !("ok" in value) || typeof value.ok !== "boolean") throw new Error();
        resolve(value as PipelineResult<T>);
      } catch { resolve({ ok: false, error: UNREADABLE }); }
    });
    child.stdin?.on("error", () => { /* EPIPE: callback trả lỗi tiến trình. */ });
    child.stdin?.end(input === undefined ? undefined : JSON.stringify(input));
  });
}

let cached: { value: PipelineResult<PipelineOptions>; until: number } | undefined;
export async function getPipelineOptions(): Promise<PipelineResult<PipelineOptions>> {
  if (cached && cached.until > Date.now()) return cached.value;
  const value = await runPipeline<PipelineOptions>(["options", "--json"]);
  if (value.ok) cached = { value, until: Date.now() + 60_000 };
  return value;
}

let voiceCache: { value: PipelineResult<VoiceOptions>; until: number } | undefined;
export async function getVoiceOptions(): Promise<PipelineResult<VoiceOptions>> {
  if (voiceCache && voiceCache.until > Date.now()) return voiceCache.value;
  const value = await runPipeline<VoiceOptions>(["voices", "--json"]);
  if (value.ok) voiceCache = { value, until: Date.now() + 60_000 };
  return value;
}
