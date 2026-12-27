import { withUser } from "../db";
import { readObjectBytes } from "../storage/objects";
import { createZipStream, type ZipEntry } from "./zip";

export const EXPORT_MAX_RECORDINGS = 50;
export const EXPORT_MAX_RECORDING_BYTES = 50 * 1024 * 1024;

/** Các bảng thuộc về người học, xuất nguyên dòng. Luôn lọc user_id: admin còn thấy dòng của người khác qua RLS. */
const TABLES = [
  "profile",
  "lesson_progress",
  "lesson_session_start",
  "listen_pass",
  "test_attempt",
  "listening_test_result",
  "summary_attempt",
  "speech_attempt",
  "speech_usage_log",
  "phoneme_stat",
  "vocab_item",
  "daily_activity",
] as const;

type Row = Record<string, unknown>;

/**
 * Lần lượt đọc từng bản ghi khi tới lượt (mới nhất trước, trong giới hạn), rồi kết thúc bằng data.json
 * vì phần tóm tắt bản ghi chỉ biết được sau khi đọc xong. File lỗi/mất được đếm, không làm hỏng cả file ZIP.
 */
async function* exportEntries(base: Record<string, unknown>, tables: Record<string, Row[]>): AsyncGenerator<ZipEntry> {
  const paths = tables.speech_attempt
    .filter((row) => typeof row.audio_path === "string")
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .map((row) => row.audio_path as string);

  const recordings = { included: 0, missing: 0, failed: 0, omittedByLimit: 0 };
  let bytes = 0;
  for (const [index, path] of paths.entries()) {
    if (recordings.included >= EXPORT_MAX_RECORDINGS) {
      recordings.omittedByLimit = paths.length - index;
      break;
    }
    let data: Uint8Array | null;
    try {
      data = await readObjectBytes("recordings", path);
    } catch {
      recordings.failed += 1;
      continue;
    }
    if (!data) {
      recordings.missing += 1;
      continue;
    }
    if (bytes + data.byteLength > EXPORT_MAX_RECORDING_BYTES) {
      recordings.omittedByLimit = paths.length - index;
      break;
    }
    bytes += data.byteLength;
    recordings.included += 1;
    yield { name: `recordings/${path.slice(path.lastIndexOf("/") + 1)}`, data };
  }
  yield { name: "data.json", data: new TextEncoder().encode(JSON.stringify({ ...base, recordings, tables }, null, 2)) };
}

/**
 * Gói dữ liệu của người học: recordings/*.wav + data.json, trả dạng luồng để không gom cả file vào bộ nhớ.
 * Truy vấn DB xong mới trả về, nên lỗi DB vẫn throw trước khi gửi byte nào.
 */
export async function buildUserDataExportZip(
  user: { id: string; email: string },
  now = new Date(),
): Promise<{ filename: string; stream: ReadableStream<Uint8Array> }> {
  const tables = await withUser(user, async (db) => {
    const result: Record<string, Row[]> = {};
    for (const table of TABLES) {
      result[table] = await db.query(`select * from public.${table} where user_id = $1`, [user.id]);
    }
    // Bỏ admin_note và reviewed_by: ghi chú nội bộ và danh tính admin.
    result.score_report = await db.query(
      "select id, attempt_id, reason, note, phonemes, status, created_at from public.score_report where user_id = $1",
      [user.id],
    );
    result.reminder_log = await db.query(
      "select id, local_date, channel, status, is_test, lesson_slug, created_at from public.reminder_log where user_id = $1",
      [user.id],
    );
    return result;
  });

  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(now);
  const base = { exportedAt: now.toISOString(), account: { id: user.id, email: user.email } };
  return { filename: `noidi-data-${day}.zip`, stream: createZipStream(exportEntries(base, tables), now) };
}
