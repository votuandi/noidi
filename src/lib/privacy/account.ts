import { system, withUser, type Db } from "../db";
import { deleteObject, listObjects } from "../storage/objects";
import { settleInBatches } from "./batch";
import { errorCode } from "./errors";

type UserRef = { id: string };

/** Mọi file của người học: đường dẫn trong DB hợp với những gì thật sự nằm trong recordings/<user_id>/. */
async function collectRecordingPaths(user: UserRef): Promise<string[]> {
  const [rows, stored] = await Promise.all([
    withUser(user, (db) =>
      db.query<{ audio_path: string }>(
        "select audio_path from public.speech_attempt where user_id = $1 and audio_path is not null",
        [user.id],
      ),
    ),
    listObjects("recordings", `${user.id}/`),
  ]);
  return [...new Set([...rows.map((row) => row.audio_path), ...stored])];
}

/** Xóa hết các file; còn file nào lỗi thì throw để nơi gọi không đụng tới DB (gọi lại là an toàn). */
async function deleteRecordingFiles(paths: readonly string[]): Promise<void> {
  const outcomes = await settleInBatches(paths, (path) => deleteObject("recordings", path));
  const failed = outcomes.filter((outcome) => outcome.status === "rejected").length;
  if (failed > 0) throw new Error(`Không xóa được ${failed}/${paths.length} bản ghi`);
}

/** Xóa toàn bộ audio của người học, giữ nguyên điểm số. */
export async function deleteAllUserRecordings(user: UserRef): Promise<{ deletedFiles: number; clearedRows: number }> {
  const paths = await collectRecordingPaths(user);
  await deleteRecordingFiles(paths);
  // Chỉ bỏ những đường dẫn vừa xóa: bản ghi được lưu xen vào lúc này vẫn còn dấu vết trong DB để xóa lần sau.
  const cleared = await withUser(user, (db) =>
    db.query<{ id: string }>(
      `update public.speech_attempt set audio_path = null, audio_expires_at = null
       where user_id = $1 and audio_path = any($2::text[]) returning id`,
      [user.id, paths],
    ),
  );
  return { deletedFiles: paths.length, clearedRows: cleared.length };
}

/**
 * Quét lại sau khi auth.users đã mất: lượt chấm chạy xen giữa có thể đã lưu thêm file mà cron không thể thấy (dòng DB
 * đã cascade). Từ lúc này insert mới lỗi khóa ngoại nên speech-assess tự dọn. Tài khoản đã xóa xong nên không throw.
 */
async function sweepLeftoverRecordings(user: UserRef): Promise<number> {
  try {
    const outcomes = await settleInBatches(await listObjects("recordings", `${user.id}/`), (path) =>
      deleteObject("recordings", path));
    const failed = outcomes.flatMap((outcome) => (outcome.status === "rejected" ? [errorCode(outcome.reason)] : []));
    if (failed.length > 0) {
      console.error(`Xóa tài khoản: còn ${failed.length} bản ghi chưa xóa được (${[...new Set(failed)].join(", ")})`);
    }
    return outcomes.length - failed.length;
  } catch (error) {
    console.error(`Xóa tài khoản: không quét lại được kho bản ghi (${errorCode(error)})`);
    return 0;
  }
}

/** Xóa vĩnh viễn tài khoản: file trước, rồi auth.users (mọi bảng của người học cascade theo), rồi quét file sót. */
export async function deleteUserAccount(
  user: UserRef,
  options?: { onDelete?: (db: Db, deletedFiles: number) => Promise<void> },
): Promise<{ deletedFiles: number }> {
  const paths = await collectRecordingPaths(user);
  await deleteRecordingFiles(paths);
  await system(async (db) => {
    if (!options?.onDelete) {
      await db.query("delete from auth.users where id = $1", [user.id]);
      return;
    }
    const rows = await db.query<{ id: string }>(
      "delete from auth.users where id = $1 returning id",
      [user.id],
    );
    if (rows.length > 0) await options.onDelete(db, paths.length);
  });
  return { deletedFiles: paths.length + (await sweepLeftoverRecordings(user)) };
}
