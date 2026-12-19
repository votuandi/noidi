import type { PlayerSegment } from "@/features/player/controls";

export type QueueSource = "missed" | "focus" | "lesson";

export interface QueuedSentence {
  segment: PlayerSegment;
  source: QueueSource;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Lấy danh sách ID câu shadowing trọng tâm theo đúng thứ tự cấu hình:
 * ưu tiên `payload.tests.shadow`, fallback về thứ tự `segment.shadow === true` cho bài cũ.
 */
export function extractShadowSegmentIds(payload: unknown): string[] {
  if (!isRecord(payload)) return [];

  if (isRecord(payload.tests) && Array.isArray(payload.tests.shadow)) {
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const item of payload.tests.shadow) {
      if (typeof item === "string" && item.trim().length > 0 && !seen.has(item)) {
        seen.add(item);
        ids.push(item);
      }
    }
    if (ids.length > 0) return ids;
  }

  if (Array.isArray(payload.segments)) {
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const seg of payload.segments) {
      if (
        isRecord(seg) &&
        seg.shadow === true &&
        typeof seg.id === "string" &&
        seg.id.trim().length > 0 &&
        !seen.has(seg.id)
      ) {
        seen.add(seg.id);
        ids.push(seg.id);
      }
    }
    return ids;
  }

  return [];
}

/**
 * Xếp hàng câu luyện Nghe – nhắc lại:
 * 1) Câu nghe sót (từ bài test)
 * 2) Câu shadowing trọng tâm (đúng thứ tự admin chọn)
 * 3) Các câu còn lại theo thứ tự bài
 * Khử trùng lặp và bỏ qua ID không tồn tại trong `segments`.
 */
export function buildRepeatQueue(
  segments: readonly PlayerSegment[],
  missedSegmentIds: readonly string[],
  shadowSegmentIds: readonly string[],
): QueuedSentence[] {
  const byId = new Map<string, PlayerSegment>();
  for (const seg of segments) {
    byId.set(seg.id, seg);
  }

  const seen = new Set<string>();
  const queue: QueuedSentence[] = [];

  const pushById = (id: string, source: QueueSource) => {
    if (seen.has(id)) return;
    const segment = byId.get(id);
    if (!segment) return;
    seen.add(id);
    queue.push({ segment, source });
  };

  for (const id of missedSegmentIds) pushById(id, "missed");
  for (const id of shadowSegmentIds) pushById(id, "focus");
  for (const seg of segments) pushById(seg.id, "lesson");

  return queue;
}
