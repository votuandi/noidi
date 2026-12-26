import { withUser } from "../db";
import { readObjectBytes } from "../storage/objects";
import { createZip, type ZipEntry } from "./zip";

export const EXPORT_MAX_RECORDINGS = 50;
export const EXPORT_MAX_RECORDING_BYTES = 50 * 1024 * 1024;

/** Các bảng thuộc về người học, xuất nguyên dòng. Luôn lọc user_id: admin còn thấy dòng của người khác qua RLS. */
const TABLES = [
  "profile",
  "lesson_progress",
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

async function readRecordings(rows: readonly Row[]) {
  const paths = rows
    .filter((row) => typeof row.audio_path === "string")
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .map((row) => row.audio_path as string);

  const entries: ZipEntry[] = [];
  let bytes = 0;
  let missing = 0;
  let omitted = 0;
  for (const [index, path] of paths.entries()) {
    if (entries.length >= EXPORT_MAX_RECORDINGS) {
      omitted = paths.length - index;
      break;
    }
    const data = await readObjectBytes("recordings", path);
    if (!data) {
      missing += 1;
    } else if (bytes + data.byteLength > EXPORT_MAX_RECORDING_BYTES) {
      omitted = paths.length - index;
      break;
    } else {
      bytes += data.byteLength;
      entries.push({ name: `recordings/${path.slice(path.lastIndexOf("/") + 1)}`, data });
    }
  }
  return { entries, summary: { included: entries.length, missing, omittedByLimit: omitted } };
}

/** Gói dữ liệu của người học: data.json + recordings/*.wav (mới nhất trước, trong giới hạn). */
export async function buildUserDataExportZip(
  user: { id: string; email: string },
  now = new Date(),
): Promise<{ filename: string; bytes: Uint8Array }> {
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
    return result;
  });

  const recordings = await readRecordings(tables.speech_attempt);
  const data = {
    exportedAt: now.toISOString(),
    account: { id: user.id, email: user.email },
    recordings: recordings.summary,
    tables,
  };
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(now);
  return {
    filename: `noidi-data-${day}.zip`,
    bytes: createZip(
      [{ name: "data.json", data: new TextEncoder().encode(JSON.stringify(data, null, 2)) }, ...recordings.entries],
      now,
    ),
  };
}
