import { beforeEach, describe, expect, it, vi } from "vitest";
import { adminCopy } from "../../../../../content/admin";

const {
  requireAdminMock,
  withUserMock,
  pipelineEnabledMock,
  contentRootMock,
  validateLessonMock,
  refreshMock,
  readFileMock,
  writeFileMock,
} = vi.hoisted(() => ({
  requireAdminMock: vi.fn(),
  withUserMock: vi.fn(),
  pipelineEnabledMock: vi.fn(),
  contentRootMock: vi.fn(),
  validateLessonMock: vi.fn(),
  refreshMock: vi.fn(),
  readFileMock: vi.fn(),
  writeFileMock: vi.fn(),
}));

vi.mock("next/cache", () => ({
  refresh: refreshMock,
}));

vi.mock("node:fs/promises", () => ({
  readFile: readFileMock,
  writeFile: writeFileMock,
}));

vi.mock("@noidi/lesson-schema", () => ({
  validateLesson: validateLessonMock,
}));

vi.mock("../../../../../lib/auth/session", () => ({
  requireAdmin: requireAdminMock,
}));

vi.mock("../../../../../lib/db", () => ({
  withUser: withUserMock,
  pgError: (error: unknown) => {
    const err = error as { code?: string; message?: string };
    return { code: err?.code ?? null, message: err?.message ?? "" };
  },
}));

vi.mock("../../../../../features/admin/pipeline/flag", () => ({
  pipelineEnabled: pipelineEnabledMock,
}));

vi.mock("../../../../../features/admin/pipeline/run", () => ({
  contentRoot: contentRootMock,
}));

import { saveShadowPassages } from "./actions";

const SAMPLE_PAYLOAD = {
  id: "daily-standup",
  segments: [
    {
      id: "s1",
      speaker: "A",
      startMs: 0,
      endMs: 9_000,
      text: "Good morning everyone.",
      words: [{ t: "Good", s: 0, e: 3000 }, { t: "morning", s: 3000, e: 6000 }, { t: "everyone.", s: 6000, e: 9000 }],
    },
    {
      id: "s2",
      speaker: "A",
      startMs: 9_000,
      endMs: 18_000,
      text: "Let's start the meeting.",
      words: [{ t: "Let's", s: 9000, e: 12000 }, { t: "start", s: 12000, e: 15000 }, { t: "meeting.", s: 15000, e: 18000 }],
    },
    {
      id: "s3",
      speaker: "B",
      startMs: 18_000,
      endMs: 28_000,
      text: "Sounds good to me.",
      words: [{ t: "Sounds", s: 18000, e: 22000 }, { t: "good", s: 22000, e: 28000 }],
    },
  ],
};

describe("saveShadowPassages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAdminMock.mockResolvedValue({ id: "admin-1", email: "admin@noidi.vn" });
    pipelineEnabledMock.mockReturnValue(true);
    contentRootMock.mockReturnValue("/tmp/content/lessons");
    validateLessonMock.mockReturnValue({ ok: true, errors: [] });
    writeFileMock.mockResolvedValue(undefined);
  });

  it("chặn non-admin khi requireAdmin từ chối", async () => {
    requireAdminMock.mockRejectedValueOnce(new Error("REDIRECT:/login"));
    await expect(
      saveShadowPassages({
        slug: "daily-standup",
        source: "db",
        base: "1",
        passages: [["s1", "s2"], ["s3"]],
      }),
    ).rejects.toThrow("REDIRECT:/login");
    expect(withUserMock).not.toHaveBeenCalled();
  });

  it("chặn source=local khi NOIDI_ADMIN_PIPELINE tắt (fail-closed)", async () => {
    pipelineEnabledMock.mockReturnValue(false);
    const res = await saveShadowPassages({
      slug: "daily-standup",
      source: "local",
      base: "2026-12-20T00:00:00Z",
      passages: [["s1", "s2"], ["s3"]],
    });
    expect(res).toEqual({ ok: false, error: adminCopy.shadowPassages.errors.localOff });
    expect(writeFileMock).not.toHaveBeenCalled();
  });

  it("lưu source=local ra shadow-passages.json khi hợp lệ và gọi refresh", async () => {
    readFileMock.mockResolvedValueOnce(
      JSON.stringify({
        provider: "azure",
        voices: { A: "en-US-JennyNeural", B: "en-US-GuyNeural" },
        ratePct: 0,
        turnPauseMs: 300,
        sentencePauseMs: 200,
        sampleRate: 24000,
        cefr: "B1",
        wpmRange: [120, 160],
        scriptSha256: "abc123",
        createdAt: "2026-12-20T00:00:00Z",
        durationMs: 28_000,
        speechMs: 25_000,
        wordCount: 3,
        wpm: 140,
        lufs: -16,
        truePeak: -1.5,
        characters: 12,
        status: "approved",
        warnings: [],
        lines: [
          { id: "s1", speaker: "A", startMs: 0, endMs: 9_000, text: "One", words: [{ t: "One", s: 0, e: 9000 }] },
          { id: "s2", speaker: "A", startMs: 9_000, endMs: 18_000, text: "Two", words: [{ t: "Two", s: 9000, e: 18000 }] },
          { id: "s3", speaker: "B", startMs: 18_000, endMs: 28_000, text: "Three", words: [{ t: "Three", s: 18000, e: 28000 }] },
        ],
      }),
    );

    const res = await saveShadowPassages({
      slug: "daily-standup",
      source: "local",
      base: "2026-12-20T00:00:00Z",
      passages: [["s1", "s2"], ["s3"]],
    });

    expect(res).toEqual({ ok: true, source: "local" });
    expect(writeFileMock).toHaveBeenCalledTimes(1);
    const [writtenPath, writtenBody] = writeFileMock.mock.calls[0];
    expect(writtenPath).toBe("/tmp/content/lessons/daily-standup/shadow-passages.json");
    expect(JSON.parse(String(writtenBody))).toEqual({
      version: 1,
      passages: [["s1", "s2"], ["s3"]],
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("lưu source=db qua RPC save_lesson_content và trả version mới", async () => {
    const rpcCalls: unknown[][] = [];
    withUserMock.mockImplementationOnce(async (_user, fn) => {
      const db = {
        one: vi.fn(async (sql: string, params: unknown[]) => {
          if (sql.includes("from public.lesson where slug")) return { id: "lesson-1" };
          if (sql.includes("from public.lesson_content")) return { payload: SAMPLE_PAYLOAD };
          if (sql.includes("save_lesson_content")) {
            rpcCalls.push(params);
            return { version: 4 };
          }
          return null;
        }),
      };
      return fn(db);
    });

    const res = await saveShadowPassages({
      slug: "daily-standup",
      source: "db",
      base: "3",
      passages: [["s1", "s2"], ["s3"]],
    });

    expect(res).toEqual({ ok: true, source: "db", version: 4 });
    expect(rpcCalls).toHaveLength(1);
    expect(rpcCalls[0][0]).toBe("lesson-1");
    expect(rpcCalls[0][1]).toBe(3);
    expect(JSON.parse(String(rpcCalls[0][2])).shadowPassages).toEqual([["s1", "s2"], ["s3"]]);
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("từ chối ranh giới thiếu câu hoặc sai thứ tự", async () => {
    withUserMock.mockImplementationOnce(async (_user, fn) => {
      const db = {
        one: vi.fn(async (sql: string) => {
          if (sql.includes("from public.lesson where slug")) return { id: "lesson-1" };
          if (sql.includes("from public.lesson_content")) return { payload: SAMPLE_PAYLOAD };
          return null;
        }),
      };
      return fn(db);
    });

    const res = await saveShadowPassages({
      slug: "daily-standup",
      source: "db",
      base: "3",
      passages: [["s1", "s3"], ["s2"]],
    });

    expect(res).toEqual({ ok: false, error: adminCopy.shadowPassages.errors.invalid });
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("trả lỗi stale khi RPC save_lesson_content ném stale_version", async () => {
    withUserMock.mockRejectedValueOnce(
      Object.assign(new Error("stale_version"), { code: "P0001" }),
    );

    const res = await saveShadowPassages({
      slug: "daily-standup",
      source: "db",
      base: "3",
      passages: [["s1", "s2"], ["s3"]],
    });

    expect(res).toEqual({ ok: false, error: adminCopy.shadowPassages.errors.stale });
  });
});
