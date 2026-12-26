import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "../../../lib/db";

const mock = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  withUser: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mock.revalidatePath,
}));
vi.mock("../../../lib/auth/session", () => ({
  requireAdmin: mock.requireAdmin,
}));
vi.mock("../../../lib/db", () => ({
  withUser: mock.withUser,
}));

import { deletePlacementItemAction, savePlacementItemAction } from "./actions";

const adminUser = { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", email: "admin@test.local", isAdmin: true };
const lessonId = "11111111-1111-4111-8111-111111111111";

const validPayload = {
  speakers: [{ id: "A", name: "Alex" }],
  segments: [
    {
      id: "s1",
      speaker: "A",
      startMs: 0,
      endMs: 3000,
      text: "Good morning everyone.",
      words: [
        { t: "Good", s: 0, e: 800 },
        { t: "morning", s: 800, e: 1800 },
        { t: "everyone", s: 1800, e: 3000 },
      ],
    },
  ],
};

describe("admin placement actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mock.requireAdmin.mockResolvedValue(adminUser);
  });

  it("chặn khi chưa phải admin (requireAdmin ném lỗi/redirect)", async () => {
    mock.requireAdmin.mockRejectedValue(new Error("REDIRECT:/login"));
    await expect(
      savePlacementItemAction({
        band: "B1",
        lessonId,
        segmentId: "s1",
        question: "Người nói chào ai?",
        options: ["Mọi người", "Một khách hàng"],
        answerIndex: 0,
      }),
    ).rejects.toThrow("REDIRECT:/login");
    expect(mock.withUser).not.toHaveBeenCalled();
  });

  it("từ chối dữ liệu không hợp lệ (band, câu hỏi quá ngắn, thiếu lựa chọn, đáp án lệch)", async () => {
    const badBand = await savePlacementItemAction({
      band: "C1",
      lessonId,
      segmentId: "s1",
      question: "Câu hỏi hợp lệ?",
      options: ["A", "B"],
      answerIndex: 0,
    });
    expect(badBand.ok).toBe(false);

    const shortQuestion = await savePlacementItemAction({
      band: "B1",
      lessonId,
      segmentId: "s1",
      question: "Ngắn",
      options: ["A", "B"],
      answerIndex: 0,
    });
    expect(shortQuestion.ok).toBe(false);

    const oneOption = await savePlacementItemAction({
      band: "B1",
      lessonId,
      segmentId: "s1",
      question: "Câu hỏi hợp lệ?",
      options: ["Chỉ một"],
      answerIndex: 0,
    });
    expect(oneOption.ok).toBe(false);

    const badIndex = await savePlacementItemAction({
      band: "B1",
      lessonId,
      segmentId: "s1",
      question: "Câu hỏi hợp lệ?",
      options: ["A", "B"],
      answerIndex: 2,
    });
    expect(badIndex.ok).toBe(false);
    expect(mock.withUser).not.toHaveBeenCalled();
  });

  it("từ chối khi segmentId không có trong transcript của bài", async () => {
    mock.withUser.mockImplementation(async (_user, fn: (db: Db) => Promise<unknown>) =>
      fn({
        one: vi.fn().mockResolvedValue({
          id: lessonId,
          slug: "morning-sync",
          version: 1,
          payload: validPayload,
        }),
        query: vi.fn(),
      } as unknown as Db),
    );

    const res = await savePlacementItemAction({
      band: "B1",
      lessonId,
      segmentId: "s9",
      question: "Người nói đang ở đâu?",
      options: ["Cuộc họp sáng", "Phòng ăn"],
      answerIndex: 0,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("không tồn tại");
  });

  it("lưu upsert theo band và revalidate các đường dẫn liên quan", async () => {
    const querySpy = vi.fn().mockResolvedValue([]);
    const oneSpy = vi
      .fn()
      .mockResolvedValueOnce({
        id: lessonId,
        slug: "morning-sync",
        version: 1,
        payload: validPayload,
      })
      .mockResolvedValueOnce({ slug: "old-lesson" });

    mock.withUser.mockImplementation(async (_user, fn: (db: Db) => Promise<unknown>) =>
      fn({ one: oneSpy, query: querySpy } as unknown as Db),
    );

    const res = await savePlacementItemAction({
      band: "B1",
      lessonId,
      segmentId: "s1",
      question: "Người nói chào vào lúc nào?",
      options: ["Buổi sáng", "Buổi tối"],
      answerIndex: 0,
    });

    expect(res).toEqual({ ok: true, band: "B1" });
    expect(querySpy).toHaveBeenCalledTimes(1);
    expect(String(querySpy.mock.calls[0][0])).toContain("on conflict (band) do update");
    expect(mock.revalidatePath).toHaveBeenCalledWith("/admin/placement");
    expect(mock.revalidatePath).toHaveBeenCalledWith("/admin/lessons/system/morning-sync");
    expect(mock.revalidatePath).toHaveBeenCalledWith("/admin/lessons/system/old-lesson");
  });

  it("gỡ đoạn theo band và revalidate", async () => {
    const querySpy = vi.fn().mockResolvedValue([]);
    const oneSpy = vi.fn().mockResolvedValue({ slug: "morning-sync" });

    mock.withUser.mockImplementation(async (_user, fn: (db: Db) => Promise<unknown>) =>
      fn({ one: oneSpy, query: querySpy } as unknown as Db),
    );

    const res = await deletePlacementItemAction({ band: "B1" });
    expect(res).toEqual({ ok: true, band: "B1" });
    expect(mock.revalidatePath).toHaveBeenCalledWith("/admin/placement");
    expect(mock.revalidatePath).toHaveBeenCalledWith("/admin/lessons/system/morning-sync");
  });
});
