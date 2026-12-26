import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "../../lib/db";

const mock = vi.hoisted(() => ({
  withUser: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("../../lib/db", () => ({
  withUser: mock.withUser,
}));

import { loadPublishedPlacementClips, toPublicPlacementClip } from "./data";

const samplePayload = {
  speakers: [{ id: "A", name: "Alex" }],
  segments: [
    {
      id: "s1",
      speaker: "A",
      startMs: 1000,
      endMs: 4000,
      text: "Let us finalize the budget before noon.",
      words: [
        { t: "Let", s: 1000, e: 1200 },
        { t: "us", s: 1200, e: 1400 },
        { t: "finalize", s: 1400, e: 2000 },
        { t: "the", s: 2000, e: 2200 },
        { t: "budget", s: 2200, e: 2800 },
        { t: "before", s: 2800, e: 3300 },
        { t: "noon", s: 3300, e: 4000 },
      ],
    },
  ],
};

describe("placement data DAL", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("toPublicPlacementClip ẩn hoàn toàn answerIndex, text và words", async () => {
    mock.withUser.mockImplementation(async (_user, fn: (db: Db) => Promise<unknown>) =>
      fn({
        query: vi.fn().mockResolvedValue([
          {
            id: "item-1",
            band: "B1",
            lesson_id: "lesson-1",
            lesson_slug: "budget-sync",
            lesson_status: "published",
            segment_id: "s1",
            question: "Họ cần làm gì trước buổi trưa?",
            options: ["Chốt ngân sách", "Đặt lịch bay", "Tuyển thêm người"],
            answer_index: 0,
            media: { audio: "budget-sync/v1/audio.m4a" },
            payload: samplePayload,
          },
        ]),
      } as unknown as Db),
    );

    const clips = await loadPublishedPlacementClips({ id: "user-1" });
    expect(clips).toHaveLength(1);
    const pub = toPublicPlacementClip(clips[0]);

    expect(pub).toEqual({
      band: "B1",
      audioUrl: "/media/lessons/budget-sync/v1/audio.m4a",
      segmentId: "s1",
      startMs: 1000,
      endMs: 4000,
      question: "Họ cần làm gì trước buổi trưa?",
      options: ["Chốt ngân sách", "Đặt lịch bay", "Tuyển thêm người"],
    });
    expect("answerIndex" in pub).toBe(false);
    expect("text" in pub).toBe(false);
    expect("words" in pub).toBe(false);
    expect("segment" in pub).toBe(false);
  });

  it("bỏ qua bài bị archived và lọc tường minh status = 'published' trong SQL", async () => {
    const querySpy = vi.fn().mockResolvedValue([
      {
        id: "item-archived",
        band: "A2",
        lesson_id: "lesson-archived",
        lesson_slug: "old-lesson",
        lesson_status: "archived",
        segment_id: "s1",
        question: "Câu hỏi bài đã gỡ?",
        options: ["A", "B"],
        answer_index: 0,
        media: { audio: "old-lesson/v1/audio.m4a" },
        payload: samplePayload,
      },
      {
        id: "item-pub",
        band: "B2",
        lesson_id: "lesson-pub",
        lesson_slug: "active-lesson",
        lesson_status: "published",
        segment_id: "s1",
        question: "Câu hỏi bài đang xuất bản?",
        options: ["A", "B"],
        answer_index: 1,
        media: { audio: "active-lesson/v1/audio.m4a" },
        payload: samplePayload,
      },
    ]);

    mock.withUser.mockImplementation(async (_user, fn: (db: Db) => Promise<unknown>) =>
      fn({ query: querySpy } as unknown as Db),
    );

    const clips = await loadPublishedPlacementClips({ id: "user-1" });
    expect(querySpy).toHaveBeenCalledTimes(1);
    expect(String(querySpy.mock.calls[0][0])).toContain("status = 'published'");
    expect(clips).toHaveLength(1);
    expect(clips[0].band).toBe("B2");
    expect(clips[0].lessonSlug).toBe("active-lesson");
  });
});
