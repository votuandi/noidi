import { EventEmitter } from "node:events";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock("node:child_process", () => ({ ...mock, execFile: vi.fn() }));
import { readRunState, startScriptRun } from "./runs";
let root: string;
beforeEach(async () => { root = await mkdtemp(path.join(tmpdir(), "noidi-run-")); mock.spawn.mockReset(); });
afterEach(async () => { await rm(root, { recursive: true, force: true }); });
const params = { provider: "gemini", model: "fake", effort: "medium", force: false };
it("khóa treo và 10 dòng mới nhất, bỏ dòng hỏng", async () => {
  const folder = path.join(root, "test", ".pipeline"); await mkdir(folder, { recursive: true });
  const now = new Date();
  await writeFile(path.join(folder, "lock.json"), JSON.stringify({ ...params, runId: "old", heartbeatAt: new Date(+now - 61_000).toISOString() }));
  await writeFile(path.join(folder, "runs.jsonl"), Array.from({ length: 12 }, (_, i) => JSON.stringify({ ...params, runId: `${i}`, result: "ok", startedAt: now.toISOString() })).join("\n") + "\nbad\n");
  const state = await readRunState(root, "test", now);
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
