import { system } from "../db";
import { deleteObject } from "../storage/objects";
import { settleInBatches } from "./batch";

export interface CleanupResult {
  ok: boolean;
  runId: string;
  deletedFiles: number;
  clearedRows: number;
  errors: string[];
}

/** Mã lỗi ngắn để ghi nhật ký. Không dùng nguyên message: lỗi của fs chứa đường dẫn có user_id. */
function errorCode(error: unknown): string {
  if (error && typeof error === "object") {
    const { code, message } = error as { code?: unknown; message?: unknown };
    if (typeof code === "string") return code;
    const http = typeof message === "string" ? /HTTP \d{3}/.exec(message) : null;
    if (http) return http[0];
  }
  return "unknown";
}

function summarizeErrors(errors: readonly unknown[]): string[] {
  const counts = new Map<string, number>();
  for (const error of errors) {
    const code = errorCode(error);
    counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  return [...counts].map(([code, count]) => `Không xóa được ${count} file (${code})`);
}

async function finishRun(result: CleanupResult): Promise<void> {
  await system((db) =>
    db.query(
      `update public.recording_cleanup_run
       set finished_at = now(), status = $2, deleted_files = $3, cleared_rows = $4, error_message = $5
       where id = $1`,
      [
        result.runId,
        result.ok ? "ok" : "error",
        result.deletedFiles,
        result.clearedRows,
        result.errors.length > 0 ? result.errors.join("; ") : null,
      ],
    ),
  );
}

/**
 * Xóa mọi bản ghi quá hạn của tất cả người học và ghi một dòng recording_cleanup_run.
 * Chỉ bỏ audio_path của dòng đã xóa được file; file lỗi giữ nguyên để lần chạy sau thử lại.
 * Không giữ transaction trong lúc gọi kho file.
 */
export async function cleanupExpiredRecordings(): Promise<CleanupResult> {
  const run = await system((db) =>
    db.one<{ id: string }>("insert into public.recording_cleanup_run (status) values ('running') returning id"),
  );
  if (!run) throw new Error("Không tạo được nhật ký dọn bản ghi");

  const result: CleanupResult = { ok: true, runId: run.id, deletedFiles: 0, clearedRows: 0, errors: [] };
  try {
    const expired = await system((db) =>
      db.query<{ id: string; audio_path: string }>(
        `select id, audio_path from public.speech_attempt
         where audio_path is not null and audio_expires_at <= now()
         order by audio_expires_at`,
      ),
    );
    const outcomes = await settleInBatches(expired, (row) => deleteObject("recordings", row.audio_path));
    const deletedIds = expired.filter((_, i) => outcomes[i].status === "fulfilled").map((row) => row.id);
    result.deletedFiles = deletedIds.length;
    result.errors = summarizeErrors(outcomes.flatMap((o) => (o.status === "rejected" ? [o.reason] : [])));
    result.ok = result.errors.length === 0;

    if (deletedIds.length > 0) {
      const cleared = await system((db) =>
        db.query<{ id: string }>(
          `update public.speech_attempt set audio_path = null, audio_expires_at = null
           where id = any($1::uuid[]) returning id`,
          [deletedIds],
        ),
      );
      result.clearedRows = cleared.length;
    }
  } catch (error) {
    result.ok = false;
    result.errors.push(`Lỗi cơ sở dữ liệu (${errorCode(error)})`);
    await finishRun(result).catch(() => {});
    throw error;
  }
  await finishRun(result);
  return result;
}
