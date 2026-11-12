import { EventEmitter } from "node:events";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock("node:child_process", () => ({ ...mock, execFile: vi.fn() }));
import { readRunState, startScriptRun, startAudioRun } from "./runs";
let root: string;
beforeEach(async () => { root = await mkdtemp(path.join(tmpdir(), "noidi-run-")); mock.spawn.mockReset(); });
afterEach(async () => { await rm(root, { recursive: true, force: true }); });
const params = { provider: "gemini", model: "fake", effort: "medium", force: false };
it("khóa treo và 10 dòng mới nhất, bỏ dòng hỏng", async () => {
  const folder = path.join(root, "test", ".pipeline"); await mkdir(folder, { recursive: true });
  const now = new Date();
  await writeFile(path.join(folder, "lock.json"), JSON.stringify({ ...params, runId: "old", heartbeatAt: new Date(+now - 61_000).toISOString() }));
  await writeFile(path.join(folder, "runs.jsonl"), Array.from({ length: 12 }, (_, i) => JSON.stringify({ ...params, runId: `${i}`, result: "ok", startedAt: now.toISOString() })).join("\n") + "\nbad\n");
  const state = await readRunState(root, "test", "script", now);
  expect(state.active).toBeNull(); expect(state.history).toHaveLength(10);
  expect(state.history[0].result).toBe("interrupted"); expect(state.history[1].runId).toBe("11");
});
it("chỉ một lượt song song nhận được khóa", async () => {
  mock.spawn.mockImplementation(() => { const child = Object.assign(new EventEmitter(), { unref: vi.fn() }); queueMicrotask(() => child.emit("spawn")); return child; });
  const results = await Promise.all([startScriptRun(root, "test", params), startScriptRun(root, "test", params)]);
  expect(results.filter((r) => r.ok)).toHaveLength(1); expect(mock.spawn).toHaveBeenCalledTimes(1);
});
it("spawn lỗi dọn khóa và lưu thất bại", async () => {
  mock.spawn.mockImplementation(() => { const child = new EventEmitter(); queueMicrotask(() => child.emit("error", new Error("missing"))); return child; });
  expect(await startScriptRun(root, "test", params)).toMatchObject({ ok: false });
  await expect(readFile(path.join(root, "test/.pipeline/lock.json"))).rejects.toMatchObject({ code: "ENOENT" });
  expect((await readRunState(root, "test")).history[0]).toMatchObject({ result: "failed", retryable: false });
});
it("khóa rỗng vừa tạo vẫn được coi là đang chạy", async () => {
  const folder = path.join(root, "test", ".pipeline"); await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, "lock.json"), "");
  expect(await startScriptRun(root, "test", params)).toMatchObject({ ok: false });
  expect(mock.spawn).not.toHaveBeenCalled();
});

const audio = { provider: "fake", voices: { A: "en-IN-NeerjaNeural" }, ratePct: -5, turnPauseMs: 600, force: true };
it("lọc lịch sử theo kind, giữ khóa audio và chuyển khóa cũ thành interrupted", async () => {
  const folder = path.join(root, "test", ".pipeline"); await mkdir(folder, { recursive: true });
  const now = new Date();
  await writeFile(path.join(folder, "lock.json"), JSON.stringify({ ...audio, kind: "audio", runId: "old", heartbeatAt: new Date(+now - 61_000).toISOString() }));
  await writeFile(path.join(folder, "runs.jsonl"), [
    { ...params, runId: "legacy", result: "ok", startedAt: now.toISOString() },
    { ...audio, kind: "audio", runId: "audio", result: "ok", startedAt: now.toISOString() },
  ].map((v) => JSON.stringify(v)).join("\n"));
  expect((await readRunState(root, "test", "script", now)).history.map((r) => r.runId)).toEqual(["legacy"]);
  expect((await readRunState(root, "test", "audio", now)).history[0]).toMatchObject({ kind: "audio", result: "interrupted", durationMs: null });
  await writeFile(path.join(folder, "lock.json"), JSON.stringify({ ...audio, kind: "audio", heartbeatAt: now.toISOString() }));
  expect((await readRunState(root, "test", "script", now)).active?.kind).toBe("audio");
});
it("truyền đủ tham số audio và run-id vào spawn", async () => {
  mock.spawn.mockImplementation(() => { const child = Object.assign(new EventEmitter(), { unref: vi.fn() }); queueMicrotask(() => child.emit("spawn")); return child; });
  expect(await startAudioRun(root, "test", audio)).toEqual({ ok: true });
  const args = mock.spawn.mock.calls[0][1] as string[];
  expect(args.slice(4, -2)).toEqual(["audio", "test", "--root", root, "--provider", "fake", "--voice", "A=en-IN-NeerjaNeural", "--pause-ms", "600", "--rate", "-5", "--force"]);
  expect(args.at(-2)).toBe("--run-id");
});

it("lọc annotate và truyền overwrite-manual", async () => {
  const { startAnnotateRun } = await import("./runs");
  mock.spawn.mockImplementation(() => { const child = Object.assign(new EventEmitter(), { unref: vi.fn() }); queueMicrotask(() => child.emit("spawn")); return child; });
  expect(await startAnnotateRun(root, "test", { provider: "fake", model: "fake", effort: "medium", overwriteManual: true })).toEqual({ ok: true });
  expect(mock.spawn.mock.calls[0][1]).toContain("--overwrite-manual");
  const folder = path.join(root, "test", ".pipeline");
  await writeFile(path.join(folder, "runs.jsonl"), JSON.stringify({ ...params, kind: "annotate", runId: "ann", result: "ok", startedAt: new Date().toISOString() }));
  expect((await readRunState(root, "test", "annotate")).history[0].kind).toBe("annotate");
  expect((await readRunState(root, "test", "script")).history).toEqual([]);
});

it("tests chuyển đủ part, overwrite và giữ kind lịch sử", async () => {
  const { startTestsRun } = await import("./runs");
  mock.spawn.mockImplementation(() => { const child = Object.assign(new EventEmitter(), { unref: vi.fn() }); queueMicrotask(() => child.emit("spawn")); return child; });
  expect(await startTestsRun(root, "test", { provider: "fake", model: "fake", effort: "medium", part: "gaps", overwriteManual: true })).toEqual({ ok: true });
  expect(mock.spawn.mock.calls[0][1].slice(4, -2)).toEqual(["tests", "test", "--root", root, "--provider", "fake", "--model", "fake", "--effort", "medium", "--part", "gaps", "--overwrite-manual"]);
  const folder = path.join(root, "test", ".pipeline");
  await writeFile(path.join(folder, "runs.jsonl"), JSON.stringify({ ...params, kind: "tests", runId: "tests", result: "ok", startedAt: new Date().toISOString() }));
  expect((await readRunState(root, "test", "tests")).history[0].kind).toBe("tests");
  expect((await readRunState(root, "test", "script")).history).toEqual([]);
});
