import { describe, expect, it } from "vitest";
import {
  pickTodayLessons,
  type TodayLessonItem,
  type TodayProgressRow,
} from "./recommend";

function makeLesson(overrides: Partial<TodayLessonItem> & { id: string; slug: string }): TodayLessonItem {
  return {
    title: overrides.slug,
    situation: "Tình huống công sở",
    topic: "meetings",
    cefr: "B1",
    accent: "en-US",
    durationMs: 120_000,
    wpm: 135,
    createdAt: "2026-12-20T00:00:00.000Z",
    ...overrides,
  };
}

describe("pickTodayLessons", () => {
  it("trả primary = null và alternatives rỗng khi kho chưa có bài", () => {
    const result = pickTodayLessons({
      lessons: [],
      progress: [],
      listenLevel: "B1",
      goal: "meetings_work",
    });

    expect(result.primary).toBeNull();
    expect(result.alternatives).toEqual([]);
    expect(result.targetLevel).toBe("B1");
    expect(result.lastAccent).toBeNull();
  });

  it("ưu tiên cao nhất cho bài đang học dở có updatedAt mới nhất", () => {
    const lessons = [
      makeLesson({ id: "l1", slug: "in-progress-old", cefr: "B1" }),
      makeLesson({ id: "l2", slug: "in-progress-new", cefr: "A2", accent: "en-GB" }),
      makeLesson({ id: "l3", slug: "fresh-b1", cefr: "B1", accent: "en-US" }),
    ];
    const progress: TodayProgressRow[] = [
      {
        lessonId: "l1",
        step: "listen",
        listenPasses: 1,
        completedAt: null,
        updatedAt: "2026-12-25T10:00:00.000Z",
      },
      {
        lessonId: "l2",
        step: "shadow",
        listenPasses: 2,
        completedAt: null,
        updatedAt: "2026-12-26T10:00:00.000Z",
      },
    ];

    const result = pickTodayLessons({
      lessons,
      progress,
      listenLevel: "B1",
      goal: "meetings_work",
    });

    expect(result.primary).toEqual({
      lesson: lessons[1],
      action: "continue",
      reason: "in_progress",
    });
    expect(result.lastAccent).toBe("en-GB");
    expect(result.alternatives.map((a) => ({ id: a.lesson.id, action: a.action }))).toEqual([
      { id: "l3", action: "start" },
      { id: "l1", action: "continue" },
    ]);
  });

  it("chọn bài mới đúng CEFR + khớp mục tiêu + khác giọng bài gần nhất", () => {
    const lessons = [
      makeLesson({ id: "done", slug: "done-lesson", cefr: "B1", accent: "en-US" }),
      makeLesson({
        id: "same-accent",
        slug: "same-accent",
        cefr: "B1",
        topic: "meetings",
        accent: "en-US",
        createdAt: "2026-12-26T00:00:00.000Z",
      }),
      makeLesson({
        id: "diff-accent",
        slug: "diff-accent",
        cefr: "B1",
        topic: "clients",
        accent: "en-GB",
        createdAt: "2026-12-24T00:00:00.000Z",
      }),
      makeLesson({
        id: "other-topic",
        slug: "other-topic",
        cefr: "B1",
        topic: "news",
        accent: "en-AU",
      }),
    ];
    const progress: TodayProgressRow[] = [
      {
        lessonId: "done",
        step: "done",
        listenPasses: 2,
        completedAt: "2026-12-25T12:00:00.000Z",
        updatedAt: "2026-12-25T12:00:00.000Z",
      },
    ];

    const result = pickTodayLessons({
      lessons,
      progress,
      listenLevel: "B1",
      goal: "meetings_work",
    });

    expect(result.primary).toEqual({
      lesson: lessons[2],
      action: "start",
      reason: "matched",
    });
    expect(result.lastAccent).toBe("en-US");
    expect(result.alternatives.map((a) => ({ id: a.lesson.id, action: a.action }))).toEqual([
      { id: "same-accent", action: "start" },
      { id: "other-topic", action: "start" },
    ]);
  });

  it("fallback đúng thứ tự: cùng giọng -> khác mục tiêu -> CEFR gần nhất", () => {
    const lessons = [
      makeLesson({ id: "a2-news", slug: "a2-news", cefr: "A2", topic: "news", accent: "en-US" }),
      makeLesson({ id: "b2-meetings", slug: "b2-meetings", cefr: "B2", topic: "meetings", accent: "en-GB" }),
    ];

    const result = pickTodayLessons({
      lessons,
      progress: [],
      listenLevel: "B1",
      goal: "meetings_work",
    });

    // Cả A2 và B2 đều cách B1 1 bậc; B2 khớp topic meetings nên thắng
    // Không có bài nào cùng trình độ B1 nên alternatives rỗng (không lấp bài khác trình độ)
    expect(result.primary).toEqual({
      lesson: lessons[1],
      action: "start",
      reason: "fallback",
    });
    expect(result.alternatives).toEqual([]);
  });

  it("khi đã học hết mọi bài, chọn bài có completedAt cũ nhất để ôn lại", () => {
    const lessons = [
      makeLesson({ id: "l1", slug: "lesson-1", cefr: "B1" }),
      makeLesson({ id: "l2", slug: "lesson-2", cefr: "B1" }),
      makeLesson({ id: "l3", slug: "lesson-3", cefr: "B2" }),
    ];
    const progress: TodayProgressRow[] = [
      {
        lessonId: "l1",
        step: "done",
        listenPasses: 2,
        completedAt: "2026-12-20T00:00:00.000Z",
        updatedAt: "2026-12-20T00:00:00.000Z",
      },
      {
        lessonId: "l2",
        step: "done",
        listenPasses: 2,
        completedAt: "2026-12-10T00:00:00.000Z",
        updatedAt: "2026-12-10T00:00:00.000Z",
      },
      {
        lessonId: "l3",
        step: "done",
        listenPasses: 2,
        completedAt: "2026-12-25T00:00:00.000Z",
        updatedAt: "2026-12-25T00:00:00.000Z",
      },
    ];

    const result = pickTodayLessons({
      lessons,
      progress,
      listenLevel: "B1",
      goal: null,
    });

    expect(result.primary).toEqual({
      lesson: lessons[1],
      action: "review",
      reason: "all_completed",
    });
    // Chỉ giữ bài cùng trình độ B1 (l1), không lấy bài B2 (l3); action là "review"
    expect(result.alternatives.map((a) => ({ id: a.lesson.id, action: a.action }))).toEqual([
      { id: "l1", action: "review" },
    ]);
  });

  it("mặc định targetLevel là B1 khi listenLevel rỗng hoặc không hợp lệ, và trả 0 bài thay thế khi chỉ có 1 bài", () => {
    const onlyLesson = makeLesson({ id: "solo", slug: "solo-lesson", cefr: "B1" });
    const result = pickTodayLessons({
      lessons: [onlyLesson],
      progress: [],
      listenLevel: "C2",
      goal: "unknown",
    });

    expect(result.targetLevel).toBe("B1");
    expect(result.primary?.lesson.id).toBe("solo");
    expect(result.alternatives).toEqual([]);
  });

  it("alternatives chỉ lọc đúng trình độ targetLevel, không lấp bằng bài khác trình độ", () => {
    const lessons = [
      makeLesson({ id: "b1-main", slug: "b1-main", cefr: "B1" }),
      makeLesson({ id: "a2-other", slug: "a2-other", cefr: "A2" }),
      makeLesson({ id: "b2-other", slug: "b2-other", cefr: "B2" }),
    ];

    const result = pickTodayLessons({
      lessons,
      progress: [],
      listenLevel: "B1",
      goal: null,
    });

    expect(result.primary?.lesson.id).toBe("b1-main");
    expect(result.alternatives).toEqual([]);
  });
});
