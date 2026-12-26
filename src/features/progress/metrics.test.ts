import { describe, expect, it } from "vitest";
import {
  computeProgressSummary,
  computeStreakDays,
  getMondayDateString,
  WEAK_PHONEME_MIN_ATTEMPTS,
} from "./metrics";

describe("getMondayDateString", () => {
  it("tính đúng Thứ Hai của tuần ISO cho mọi ngày trong tuần", () => {
    expect(getMondayDateString("2026-12-21")).toBe("2026-12-21"); // Thứ Hai
    expect(getMondayDateString("2026-12-26")).toBe("2026-12-21"); // Thứ Bảy
    expect(getMondayDateString("2026-12-27")).toBe("2026-12-21"); // Chủ Nhật
    expect(getMondayDateString("2026-12-28")).toBe("2026-12-28"); // Thứ Hai tuần sau
  });
});

describe("computeStreakDays", () => {
  it("đếm chuỗi liên tiếp kết thúc ở hôm nay", () => {
    expect(
      computeStreakDays(
        ["2026-12-26", "2026-12-25", "2026-12-24", "2026-12-22"],
        "2026-12-26",
      ),
    ).toBe(4);
  });

  it("giữ nguyên chuỗi nếu hôm nay chưa học nhưng hôm qua có học", () => {
    expect(computeStreakDays(["2026-12-25", "2026-12-24"], "2026-12-26")).toBe(
      2,
    );
  });

  it("trả về 0 khi nghỉ từ 2 ngày trở lên hoặc dữ liệu rỗng", () => {
    expect(computeStreakDays(["2026-12-23"], "2026-12-26")).toBe(0);
    expect(computeStreakDays([], "2026-12-26")).toBe(0);
  });
});

describe("computeProgressSummary", () => {
  it("xử lý sạch trạng thái rỗng hoàn toàn", () => {
    const summary = computeProgressSummary({
      timezone: "Asia/Ho_Chi_Minh",
      dailyGoalMinutes: 20,
      lessonsDoneTotal: 0,
      dailyActivities: [],
      listeningResults: [],
      testAttempts: [],
      speechAttempts: [],
      phonemeStats: [],
      now: new Date("2026-12-26T07:00:00.000Z"),
    });

    expect(summary.hasAnyActivity).toBe(false);
    expect(summary.weeks).toHaveLength(8);
    expect(summary.weeks[7].weekStart).toBe("2026-12-21");
    expect(summary.weeks[7].label).toBe("21/12");
    expect(summary.overview.weeklyGoalMinutes).toBe(100);
    expect(summary.overview.streakDays).toBe(0);
    expect(summary.weakPhonemes).toEqual([]);
    expect(summary.nearThresholdPhoneme).toBeNull();
    expect(summary.topListeningErrors).toEqual([]);
  });

  it("lọc âm yếu theo ngưỡng 10 lần (biên 9 vs 10) và tính xu hướng 4 tuần", () => {
    const summary = computeProgressSummary({
      timezone: "Asia/Ho_Chi_Minh",
      dailyGoalMinutes: 15,
      lessonsDoneTotal: 2,
      dailyActivities: [
        { date: "2026-12-26", minutes: 18, sentences_shadowed: 12, lessons_done: 1 },
      ],
      listeningResults: [],
      testAttempts: [],
      speechAttempts: [
        {
          overall: 70,
          created_at: "2026-12-03T08:00:00.000Z", // tuần 30/11
          words: [
            {
              word: "thanks",
              score: 60,
              phonemes: [
                { phoneme: "th", score: 52 },
                { phoneme: "s", score: 60 },
              ],
            },
          ],
        },
        {
          overall: 80,
          created_at: "2026-12-24T08:00:00.000Z", // tuần 21/12
          words: [
            {
              word: "thanks",
              score: 76,
              phonemes: [
                { phoneme: "θ", score: 64 },
                { phoneme: "s", score: 72 },
              ],
            },
          ],
        },
      ],
      phonemeStats: [
        { phoneme: "z", attempts: WEAK_PHONEME_MIN_ATTEMPTS - 1, avg_score: 40 }, // 9 lần -> loại
        { phoneme: "th", attempts: WEAK_PHONEME_MIN_ATTEMPTS, avg_score: 58 }, // 10 lần -> chọn
        { phoneme: "s", attempts: 18, avg_score: 65 },
        { phoneme: "r", attempts: 15, avg_score: 71 },
        { phoneme: "t", attempts: 14, avg_score: 85 },
      ],
      now: new Date("2026-12-26T07:00:00.000Z"),
    });

    expect(summary.trackedPhonemesCount).toBe(4);
    expect(summary.weakPhonemes.map((p) => p.phoneme)).toEqual(["θ", "s", "ɹ"]);
    expect(summary.weakPhonemes[0].delta4w).toBe(12); // 64 - 52
    expect(summary.weakPhonemes[1].delta4w).toBe(12); // 72 - 60
    expect(summary.weakPhonemes[2].delta4w).toBeNull();
    expect(summary.nearThresholdPhoneme).toBeNull();
  });

  it("trả về nearThresholdPhoneme khi chưa có âm nào đạt 10 lần", () => {
    const summary = computeProgressSummary({
      timezone: "Asia/Ho_Chi_Minh",
      lessonsDoneTotal: 0,
      dailyActivities: [],
      listeningResults: [],
      testAttempts: [],
      speechAttempts: [],
      phonemeStats: [
        { phoneme: "s", attempts: 4, avg_score: 60 },
        { phoneme: "th", attempts: 8, avg_score: 55 },
      ],
      now: new Date("2026-12-26T07:00:00.000Z"),
    });

    expect(summary.weakPhonemes).toEqual([]);
    expect(summary.nearThresholdPhoneme).toEqual({ phoneme: "θ", attempts: 8 });
  });

  it("tính đúng múi giờ VN sát nửa đêm (00:30 giờ VN = 17:30 UTC hôm trước)", () => {
    // 2026-12-21 là Thứ Hai ở VN. 2026-12-20T17:30:00Z = 2026-12-21T00:30:00+07:00
    const summary = computeProgressSummary({
      timezone: "Asia/Ho_Chi_Minh",
      lessonsDoneTotal: 1,
      dailyActivities: [
        { date: "2026-12-21", minutes: 15, sentences_shadowed: 5, lessons_done: 1 },
      ],
      listeningResults: [
        {
          overall_score: 88,
          error_stats: { "final-sound": 2, "weak-form": 1 },
          created_at: "2026-12-20T17:30:00.000Z",
        },
      ],
      testAttempts: [],
      speechAttempts: [
        {
          overall: 79,
          words: [],
          created_at: "2026-12-20T17:30:00.000Z",
        },
      ],
      phonemeStats: [],
      now: new Date("2026-12-21T05:00:00.000Z"),
    });

    const currentWeek = summary.weeks[7];
    expect(currentWeek.weekStart).toBe("2026-12-21");
    expect(currentWeek.listeningAvg).toBe(88);
    expect(currentWeek.pronunciationAvg).toBe(79);
    // Fallback error rate khi không có test_attempt: 100 - (2 / 1) * 20 = 60
    expect(currentWeek.errorGroupRates["final-sound"]).toBe(60);
    expect(currentWeek.errorGroupRates["weak-form"]).toBe(80);
  });

  it("ưu tiên tính tỷ lệ đúng nhóm lỗi nghe từ test_attempt (gap + dictation) và gom top 3", () => {
    const summary = computeProgressSummary({
      timezone: "Asia/Ho_Chi_Minh",
      lessonsDoneTotal: 2,
      dailyActivities: [],
      listeningResults: [
        {
          overall_score: 75,
          error_stats: { "final-sound": 3, "weak-form": 2, linking: 1, "word-miss": 4 },
          created_at: "2026-12-24T10:00:00.000Z",
        },
      ],
      testAttempts: [
        {
          type: "gap",
          created_at: "2026-12-24T09:50:00.000Z",
          answers: {
            items: [
              { group: "final-sound", status: "correct" },
              { group: "final-sound", status: "wrong" },
              { group: "linking", status: "correct" },
            ],
          },
        },
        {
          type: "dictation",
          created_at: "2026-12-24T09:55:00.000Z",
          answers: {
            items: [
              {
                errors: [{ kind: "missing-word" }],
              },
              {
                errors: [],
              },
            ],
          },
        },
      ],
      speechAttempts: [],
      phonemeStats: [],
      now: new Date("2026-12-26T07:00:00.000Z"),
    });

    const currentWeek = summary.weeks[7];
    // final-sound: gap 1/2 + dictation 2/2 (không có lỗi missing-final-sound) = 3/4 = 75%
    expect(currentWeek.errorGroupRates["final-sound"]).toBe(75);
    // linking: gap 1/1 = 100%
    expect(currentWeek.errorGroupRates.linking).toBe(100);
    // word-miss: dictation 1/2 = 50%
    expect(currentWeek.errorGroupRates["word-miss"]).toBe(50);

    expect(summary.topListeningErrors.map((e) => e.group)).toEqual([
      "word-miss",
      "final-sound",
      "weak-form",
    ]);
    expect(summary.topListeningErrors[0].totalErrors).toBe(4);
    expect(summary.topListeningErrors[0].accuracyRate).toBe(50);
  });
});

it("nghỉ Chủ nhật và thứ Hai thuộc hai tuần", () => {
  expect(computeStreakDays(["2026-12-26", "2026-12-29"], "2026-12-29")).toBe(2);
});
it.each([14, 15])("chỉ tăng chuỗi khi đủ phút (%i)", (minutes) => {
  const { overview } = computeProgressSummary({
    now: new Date("2026-12-26T05:00Z"),
    lessonsDoneTotal: 0,
    dailyActivities: [
      {
        date: "2026-12-24",
        minutes: 15,
        sentences_shadowed: 0,
        lessons_done: 0,
      },
      { date: "2026-12-26", minutes, sentences_shadowed: 2, lessons_done: 0 },
    ],
    listeningResults: [],
    speechAttempts: [],
    testAttempts: [],
    phonemeStats: [],
  });
  expect(overview).toMatchObject({
    todayMinutes: minutes,
    todayGoalMet: minutes === 15,
    streakDays: minutes === 15 ? 2 : 1,
    restDayUsedThisWeek: true,
  });
});
