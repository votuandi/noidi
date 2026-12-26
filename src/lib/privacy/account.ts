import { system, withUser } from "../db";
import { deleteObject, listObjects } from "../storage/objects";
import { settleInBatches } from "./batch";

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

/** Xóa vĩnh viễn tài khoản: file trước, rồi auth.users (mọi bảng của người học cascade theo). */
export async function deleteUserAccount(user: UserRef): Promise<{ deletedFiles: number }> {
  const paths = await collectRecordingPaths(user);
  await deleteRecordingFiles(paths);
  await system((db) => db.query("delete from auth.users where id = $1", [user.id]));
  return { deletedFiles: paths.length };
}
