import { describe, expect, it } from "vitest";
import { isEmptySystem, summarizeLessonStatuses } from "./lesson-status";

describe("summarizeLessonStatuses", () => {
  it("đếm bài theo trạng thái, bỏ trạng thái lạ", () => {
    const data = [{ status: "published" }, { status: "draft" }, { status: "published" }, { status: "unknown" }];
    expect(summarizeLessonStatuses({ data, error: null })).toEqual({ kind: "ok", counts: { draft: 1, published: 2, archived: 0 } });
  });

  it("lỗi truy vấn hoặc không có dữ liệu thì trả error (dashboard hiện khối lỗi DB)", () => {
    expect(summarizeLessonStatuses({ data: null, error: { message: "permission denied" } })).toEqual({ kind: "error" });
    expect(summarizeLessonStatuses({ data: [{ status: "draft" }], error: { message: "timeout" } })).toEqual({ kind: "error" });
    expect(summarizeLessonStatuses({ data: null, error: null })).toEqual({ kind: "error" });
  });

  it("không có bài nào thì là hệ thống rỗng", () => {
    const result = summarizeLessonStatuses({ data: [], error: null });
    expect(result).toEqual({ kind: "ok", counts: { draft: 0, published: 0, archived: 0 } });
    expect(result.kind === "ok" && isEmptySystem(result.counts)).toBe(true);
    expect(isEmptySystem({ draft: 0, published: 1, archived: 0 })).toBe(false);
  });
});
