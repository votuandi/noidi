import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "../../lib/db";

const mock = vi.hoisted(() => ({
  withUser: vi.fn(),
  loadApprovedErrorRules: vi.fn(),
  getActiveSpeechThresholds: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("../../lib/db", () => ({
  withUser: mock.withUser,
}));

vi.mock("../../lib/scoring/error-rules-server", async () => {
  const actual = await vi.importActual<typeof import("../../lib/scoring/error-rules-server")>(
    "../../lib/scoring/error-rules-server",
  );
  return {
    ...actual,
    loadApprovedErrorRules: mock.loadApprovedErrorRules,
  };
});

vi.mock("../../lib/scoring/thresholds", async () => {
  const actual = await vi.importActual<typeof import("../../lib/scoring/thresholds")>(
    "../../lib/scoring/thresholds",
  );
  return {
    ...actual,
    getActiveSpeechThresholds: mock.getActiveSpeechThresholds,
  };
});

import { fetchProgressSummaryWithDb, getLearnerProgress } from "./data";

function createFakeDb(overrides?: {
  profile?: Record<string, unknown> | null;
  dailyActivities?: unknown[];
  listeningResults?: unknown[];
  testAttempts?: unknown[];
  speechAttempts?: unknown[];
  phonemeStats?: unknown[];
  completedTotal?: number;
  lessonContents?: unknown[];
  publishedLessons?: unknown[];
}) {
  const calls: Array<{ method: "one" | "query"; sql: string; params: unknown[] }> = [];

  const one = vi.fn(async (sql: string, params: unknown[] = []) => {
    calls.push({ method: "one", sql, params });
    if (sql.includes("from public.profile")) {
      return (
        overrides?.profile ?? {
          timezone: "Asia/Ho_Chi_Minh",
          daily_minutes: 15,
          speak_level: "B1",
          listen_level: "B1",
        }
      );
    }
    if (sql.includes("from public.lesson_progress")) {
      return { total: overrides?.completedTotal ?? 2 };
    }
    return null;
  });

  const query = vi.fn(async (sql: string, params: unknown[] = []) => {
    calls.push({ method: "query", sql, params });
    if (sql.includes("from public.daily_activity")) {
      return overrides?.dailyActivities ?? [];
    }
    if (sql.includes("from public.listening_test_result")) {
      return overrides?.listeningResults ?? [];
    }
    if (sql.includes("from public.test_attempt")) {
      return overrides?.testAttempts ?? [];
    }
    if (sql.includes("from public.speech_attempt")) {
      return overrides?.speechAttempts ?? [];
    }
    if (sql.includes("from public.phoneme_stat")) {
      return overrides?.phonemeStats ?? [];
    }
    if (sql.includes("from public.lesson l") && sql.includes("join public.lesson_content")) {
      return overrides?.lessonContents ?? [];
    }
    if (sql.includes("from public.lesson l") && sql.includes("left join public.lesson_progress")) {
      return overrides?.publishedLessons ?? [];
    }
    return [];
  });

  return {
    db: { one, query } as unknown as Db,
    calls,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  mock.getActiveSpeechThresholds.mockResolvedValue({
    default: { good: 80, warn: 60 },
    A2: { good: 70, warn: 50 },
    B1: { good: 80, warn: 60 },
    B2: { good: 80, warn: 60 },
  });
});

describe("fetchProgressSummaryWithDb", () => {
  it("chạy độc lập trên bất kỳ Db client nào (không gọi withUser) và lọc user_id = $1 ở mọi bảng", async () => {
    const { db, calls } = createFakeDb({
      dailyActivities: [
        { date: "2026-12-26", minutes: 20, sentences_shadowed: 10, lessons_done: 1 },
      ],
      phonemeStats: [{ phoneme: "th", attempts: 12, avg_score: 58 }],
      completedTotal: 3,
    });

    const summary = await fetchProgressSummaryWithDb(db, "learner-42", {
      now: new Date("2026-12-26T05:00:00.000Z"),
    });

    expect(mock.withUser).not.toHaveBeenCalled();
    expect(summary.overview.minutesThisWeek).toBe(20);
    expect(summary.overview.lessonsDoneTotal).toBe(3);
    expect(summary.weakPhonemes).toHaveLength(1);
    expect(summary.weakPhonemes[0].phoneme).toBe("θ");

    for (const call of calls) {
      expect(call.sql).toContain("user_id = $1");
      expect(call.params[0]).toBe("learner-42");
    }
  });
});

describe("getLearnerProgress", () => {
  it("chỉ trả luật vn_error_rule có status='approved' và ghép đúng câu đã học + bài gợi ý", async () => {
    const { db } = createFakeDb({
      dailyActivities: [
        { date: "2026-12-26", minutes: 15, sentences_shadowed: 8, lessons_done: 1 },
      ],
      phonemeStats: [{ phoneme: "th", attempts: 15, avg_score: 56 }],
      speechAttempts: [
        {
          lesson_id: "lesson-1",
          segment_id: "s1",
          overall: 68,
          created_at: "2026-12-25T08:00:00.000Z",
          words: [
            {
              word: "thanks",
              score: 60,
              phonemes: [{ phoneme: "th", score: 54 }],
            },
          ],
        },
      ],
      listeningResults: [
        {
          lesson_id: "lesson-1",
          overall_score: 72,
          error_stats: { "final-sound": 4, "weak-form": 1 },
          created_at: "2026-12-25T09:00:00.000Z",
        },
      ],
      lessonContents: [
        {
          lesson_id: "lesson-1",
          slug: "standup-delay-b1",
          title: "Báo trễ trong stand-up",
          payload: {
            speakers: [{ id: "A", name: "Alex" }],
            segments: [
              {
                id: "s1",
                speaker: "A",
                startMs: 0,
                endMs: 2000,
                text: "Thanks for waiting for the update.",
                vi: "Cảm ơn mọi người đã chờ bản cập nhật.",
                words: [{ t: "Thanks", s: 0, e: 500 }],
              },
            ],
          },
        },
      ],
      publishedLessons: [
        {
          id: "lesson-1",
          slug: "standup-delay-b1",
          title: "Báo trễ trong stand-up",
          completed: true,
        },
      ],
    });

    mock.withUser.mockImplementation(async (_user, fn) => fn(db));
    mock.loadApprovedErrorRules.mockResolvedValue([
      {
        id: "rule-approved",
        slug: "th-voiceless",
        status: "approved",
        priority: 10,
        match: { phonemes: ["θ"], position: "any" },
        titleVi: "Âm /θ/ đặt đầu lưỡi giữa hai răng",
        explainVi: "Người Việt hay đọc thành /t/ hoặc /s/.",
        tipVi: "Đặt nhẹ đầu lưỡi ra giữa hai răng rồi thổi hơi.",
        minimalPairs: [{ wordA: "thank", wordB: "tank", audioPathA: null, audioPathB: null }],
        drills: [{ id: "d1", text: "Thank you very much.", audioPath: null }],
        matches7d: 0,
        approvedAt: "2026-12-20T00:00:00.000Z",
        approvedByEmail: null,
        updatedAt: "2026-12-20T00:00:00.000Z",
      },
      {
        id: "rule-draft",
        slug: "th-draft",
        status: "draft",
        priority: 1,
        match: { phonemes: ["θ"], position: "any" },
        titleVi: "Luật nháp không được lộ",
        explainVi: "Draft",
        tipVi: "Draft",
        minimalPairs: [],
        drills: [],
        matches7d: 0,
        approvedAt: null,
        approvedByEmail: null,
        updatedAt: "2026-12-20T00:00:00.000Z",
      },
    ]);

    const res = await getLearnerProgress(
      { id: "user-1", email: "admin@noidi.vn" },
      { now: new Date("2026-12-26T05:00:00.000Z") },
    );

    expect(res.kind).toBe("ok");
    if (res.kind !== "ok") return;

    expect(res.data.weakPhonemeDetails).toHaveLength(1);
    const weak = res.data.weakPhonemeDetails[0];
    expect(weak.rules.map((r) => r.ruleId)).toEqual(["rule-approved"]);
    expect(weak.sentences).toEqual([
      {
        lessonSlug: "standup-delay-b1",
        lessonTitle: "Báo trễ trong stand-up",
        segmentId: "s1",
        text: "Thanks for waiting for the update.",
        vi: "Cảm ơn mọi người đã chờ bản cập nhật.",
        lastScore: 54,
      },
    ]);
    expect(res.data.listeningErrorDetails[0].group).toBe("final-sound");
    expect(res.data.listeningErrorDetails[0].suggestedLesson).toEqual({
      slug: "standup-delay-b1",
      title: "Báo trễ trong stand-up",
    });
    expect(res.data.speechLevelKey).toBe("B1");
  });
});
