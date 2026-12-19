import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_RECORDING_RETENTION_DAYS,
  decideRecordingStorage,
  groupSavedRecordingsByItemKey,
  normalizeRetentionDays,
  selectFirstAndBestRecordings,
  speechItemKey,
  toSavedRecordingPair,
  type StoredAttemptRow,
} from "./recordings";

const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const NOW_MS = Date.parse("2026-12-19T12:00:00.000Z");

function makeRow(overrides: Partial<StoredAttemptRow> & { id: string }): StoredAttemptRow {
  return {
    segment_id: "s1",
    overall: 70,
    audio_path: `${USER_A}/${overrides.id}.wav`,
    audio_expires_at: "2027-01-18T12:00:00.000Z",
    words: [],
    raw: {},
    created_at: "2026-12-19T10:00:00.000Z",
    ...overrides,
  };
}

describe("scoring/recordings", () => {
  const originalSecret = process.env.AUTH_SECRET;

  beforeEach(() => {
    process.env.AUTH_SECRET = "test-secret-for-recordings-unit-tests-32chars";
  });

  afterEach(() => {
    process.env.AUTH_SECRET = originalSecret;
  });

  it("speechItemKey phân biệt câu đầy đủ và cụm câu", () => {
    expect(speechItemKey("s1", null)).toBe("s1-full");
    expect(speechItemKey("s1", { chunkIndex: 0, chunkTotal: 1 })).toBe("s1-full");
    expect(speechItemKey("s1", { chunkIndex: 0, chunkTotal: 2 })).toBe("s1-chunk-0");
    expect(speechItemKey("s2", { chunkIndex: 1, chunkTotal: 2 })).toBe("s2-chunk-1");
  });

  it("normalizeRetentionDays giữ 0 và fallback 30 khi thiếu", () => {
    expect(normalizeRetentionDays(0)).toBe(0);
    expect(normalizeRetentionDays(7)).toBe(7);
    expect(normalizeRetentionDays(null)).toBe(DEFAULT_RECORDING_RETENTION_DAYS);
    expect(normalizeRetentionDays(undefined)).toBe(DEFAULT_RECORDING_RETENTION_DAYS);
  });

  it("selectFirstAndBestRecordings chọn đúng bản đầu, bản tốt nhất và bỏ bản hết hạn/thiếu file", () => {
    const r1 = makeRow({ id: "a1", overall: 62, created_at: "2026-12-19T08:00:00.000Z" });
    const r2 = makeRow({ id: "a2", overall: 84, created_at: "2026-12-19T09:00:00.000Z" });
    const r3 = makeRow({ id: "a3", overall: 84, created_at: "2026-12-19T10:00:00.000Z" });
    const expired = makeRow({
      id: "a0",
      overall: 99,
      created_at: "2026-12-19T07:00:00.000Z",
      audio_expires_at: "2026-12-19T11:59:59.000Z",
    });
    const noAudio = makeRow({
      id: "a4",
      overall: 95,
      created_at: "2026-12-19T06:00:00.000Z",
      audio_path: null,
      audio_expires_at: null,
    });

    const pair = selectFirstAndBestRecordings([r3, expired, r1, noAudio, r2], NOW_MS);
    expect(pair.first?.id).toBe("a1");
    expect(pair.best?.id).toBe("a3");
  });

  it("decideRecordingStorage xử lý đúng 4 kịch bản: lần 1, vượt best khi trùng first, vượt best mới (prune best cũ), điểm thấp, và retention=0", () => {
    // retention = 0 -> không bao giờ lưu
    expect(decideRecordingStorage({ first: null, best: null }, 80, 0)).toEqual({
      shouldStore: false,
      pruneAttemptId: null,
      pruneAudioPath: null,
    });

    // Lần 1: chưa có bản nào -> lưu first
    expect(decideRecordingStorage({ first: null, best: null }, 62, 30)).toEqual({
      shouldStore: true,
      pruneAttemptId: null,
      pruneAudioPath: null,
    });

    // Lần 2: điểm cao hơn first (và first === best) -> lưu best mới, không xóa first
    const first = makeRow({ id: "a1", overall: 62 });
    expect(decideRecordingStorage({ first, best: first }, 78, 30)).toEqual({
      shouldStore: true,
      pruneAttemptId: null,
      pruneAudioPath: null,
    });

    // Lần 3: điểm cao hơn best hiện tại (best !== first) -> lưu mới và cắt tỉa best cũ
    const best = makeRow({ id: "a2", overall: 78 });
    expect(decideRecordingStorage({ first, best }, 86, 30)).toEqual({
      shouldStore: true,
      pruneAttemptId: "a2",
      pruneAudioPath: `${USER_A}/a2.wav`,
    });

    // Lần 4: điểm thấp hơn best -> không lưu
    expect(decideRecordingStorage({ first, best }, 70, 30)).toEqual({
      shouldStore: false,
      pruneAttemptId: null,
      pruneAudioPath: null,
    });
  });

  it("toSavedRecordingPair tạo URL ký cho chính chủ và từ chối bản ghi của người khác", () => {
    const own = makeRow({ id: "a1", overall: 65 });
    const foreign = makeRow({
      id: "b1",
      overall: 92,
      audio_path: `${USER_B}/b1.wav`,
    });

    const pair = toSavedRecordingPair(USER_A, { first: own, best: foreign });
    expect(pair.first?.attemptId).toBe("a1");
    expect(pair.first?.audioUrl).toContain(`/media/recordings/${USER_A}/a1.wav?expires=`);
    expect(pair.first?.audioUrl).toContain("&sig=");
    expect(pair.best).toBeNull();
  });

  it("groupSavedRecordingsByItemKey gom nhóm đúng theo segment/chunk và loại bỏ bản hết hạn", () => {
    const rows: StoredAttemptRow[] = [
      makeRow({ id: "a1", segment_id: "s1", overall: 60, created_at: "2026-12-19T08:00:00.000Z" }),
      makeRow({ id: "a2", segment_id: "s1", overall: 85, created_at: "2026-12-19T09:00:00.000Z" }),
      makeRow({
        id: "c1",
        segment_id: "s2",
        overall: 74,
        raw: { chunkIndex: 0, chunkTotal: 2 },
        created_at: "2026-12-19T09:30:00.000Z",
      }),
      makeRow({
        id: "expired",
        segment_id: "s3",
        overall: 90,
        audio_expires_at: "2026-12-18T00:00:00.000Z",
      }),
    ];

    const grouped = groupSavedRecordingsByItemKey(USER_A, rows, NOW_MS);
    expect(Object.keys(grouped).sort()).toEqual(["s1-full", "s2-chunk-0"]);
    expect(grouped["s1-full"].first?.attemptId).toBe("a1");
    expect(grouped["s1-full"].best?.attemptId).toBe("a2");
    expect(grouped["s2-chunk-0"].first?.attemptId).toBe("c1");
    expect(grouped["s2-chunk-0"].best?.attemptId).toBe("c1");
  });
});
