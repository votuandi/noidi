export type LessonStatusCounts = Record<"draft" | "published" | "archived", number>;
export type LessonStatusResult = { kind: "ok"; counts: LessonStatusCounts } | { kind: "error" };

/** Gom kết quả `select status from lesson` thành số bài theo trạng thái; lỗi hoặc thiếu dữ liệu → `error`. */
export function summarizeLessonStatuses({ data, error }: { data: { status: string }[] | null; error: unknown }): LessonStatusResult {
  if (error || !data) return { kind: "error" };
  const counts: LessonStatusCounts = { draft: 0, published: 0, archived: 0 };
  for (const { status } of data) {
    if (status === "draft" || status === "published" || status === "archived") counts[status]++;
  }
  return { kind: "ok", counts };
}

export function isEmptySystem(counts: LessonStatusCounts): boolean {
  return counts.draft + counts.published + counts.archived === 0;
}
