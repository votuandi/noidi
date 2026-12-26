import { describe, expect, it, vi } from "vitest";
import type { Db } from "../../lib/db";
import type { WordScore } from "../../lib/scoring/types";
import {
  aggregateWordPhonemes,
  recordListeningCompletion,
  recordListenPassMinutes,
  recordSpeechProgress,
} from "./record";

function makeMockDb() {
  const query = vi.fn().mockResolvedValue([]);
  const one = vi.fn().mockResolvedValue(null);
  return {
    db: { query, one } as unknown as Db,
    query,
    one,
  };
}

describe("aggregateWordPhonemes", () => {
  it("chuẩn hóa IPA, bỏ qua âm rỗng/null và tính trung bình chính xác", () => {
    const words: WordScore[] = [
      {
        index: 0,
        word: "thanks",
        score: 70,
        errorType: "none",
        startMs: 0,
        endMs: 500,
        phonemes: [
          { phoneme: "th", score: 60 },
          { phoneme: "θ", score: 80 },
          { phoneme: "s", score: 50 },
          { phoneme: "", score: 90 },
          { phoneme: "k", score: null },
        ],
      },
    ];

    expect(aggregateWordPhonemes(words)).toEqual([
      { phoneme: "s", count: 1, avgScore: 50 },
      { phoneme: "θ", count: 2, avgScore: 70 },
    ]);
  });
});

describe("recordSpeechProgress", () => {
  it("upsert phoneme_stat và daily_activity với câu ngắn (< 30 giây)", async () => {
    const { db, query } = makeMockDb();
    await recordSpeechProgress(db, {
      userId: "user-1",
      timezone: "Asia/Ho_Chi_Minh",
      words: [
        {
          index: 0,
          word: "ship",
          score: 80,
          errorType: "none",
          startMs: 0,
          endMs: 400,
          phonemes: [{ phoneme: "sh", score: 75 }],
        },
      ],
      sentencesCount: 1,
      audioSeconds: 4,
      now: new Date("2026-12-26T05:00:00.000Z"),
    });

    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0][0]).toContain("insert into public.phoneme_stat");
    expect(query.mock.calls[0][1]).toEqual(["user-1", ["ʃ"], [1], [75]]);
    expect(query.mock.calls[1][0]).toContain("insert into public.daily_activity");
    expect(query.mock.calls[1][0]).toContain("greatest(1, public.daily_activity.minutes)");
    expect(query.mock.calls[1][1]).toEqual(["user-1", "2026-12-26", 1]);
  });

  it("cộng thêm phút thực tế khi audioSeconds >= 30 (shadow cả đoạn)", async () => {
    const { db, query } = makeMockDb();
    await recordSpeechProgress(db, {
      userId: "user-1",
      timezone: "Asia/Ho_Chi_Minh",
      words: [],
      sentencesCount: 5,
      audioSeconds: 125,
      now: new Date("2026-12-26T05:00:00.000Z"),
    });

    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][0]).toContain("public.daily_activity.minutes + excluded.minutes");
    expect(query.mock.calls[0][1]).toEqual(["user-1", "2026-12-26", 2, 5]);
  });
});

describe("recordListeningCompletion", () => {
  it("cập nhật completed_at và cộng lessons_done khi lần đầu hoàn thành", async () => {
    const { db, query, one } = makeMockDb();
    one.mockResolvedValueOnce({ timezone: "Asia/Ho_Chi_Minh" });

    await recordListeningCompletion(db, {
      userId: "user-1",
      lessonId: "lesson-1",
      contentVersion: 2,
      wasAlreadyCompleted: false,
      now: new Date("2026-12-26T05:00:00.000Z"),
    });

    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0][0]).toContain("insert into public.lesson_progress");
    expect(query.mock.calls[0][1]).toEqual(["user-1", "lesson-1", 2]);
    expect(query.mock.calls[1][0]).toContain("insert into public.daily_activity");
    expect(query.mock.calls[1][1]).toEqual(["user-1", "2026-12-26"]);
  });

  it("không cộng trùng lessons_done khi bài đã hoàn thành trước đó", async () => {
    const { db, query, one } = makeMockDb();

    await recordListeningCompletion(db, {
      userId: "user-1",
      lessonId: "lesson-1",
      contentVersion: 2,
      wasAlreadyCompleted: true,
    });

    expect(query).not.toHaveBeenCalled();
    expect(one).not.toHaveBeenCalled();
  });
});

describe("recordListenPassMinutes", () => {
  it("cộng ít nhất 1 phút cho lượt nghe ngắn và làm tròn cho lượt nghe dài", async () => {
    const { db, query, one } = makeMockDb();
    one.mockResolvedValueOnce({ timezone: "Asia/Ho_Chi_Minh" });

    await recordListenPassMinutes(db, {
      userId: "user-1",
      durationMs: 25_000,
      now: new Date("2026-12-26T05:00:00.000Z"),
    });
    expect(query.mock.calls[0][1]).toEqual(["user-1", "2026-12-26", 1]);

    one.mockResolvedValueOnce({ timezone: "Asia/Ho_Chi_Minh" });
    await recordListenPassMinutes(db, {
      userId: "user-1",
      durationMs: 185_000,
      now: new Date("2026-12-26T05:00:00.000Z"),
    });
    expect(query.mock.calls[1][1]).toEqual(["user-1", "2026-12-26", 3]);
  });
});
