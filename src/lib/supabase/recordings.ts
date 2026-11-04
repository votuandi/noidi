import type { AppSupabaseClient } from "./client";

export const RECORDINGS_BUCKET = "recordings";
export const MAX_SIGNED_URL_SECONDS = 3600;

/**
 * Đường dẫn bản ghi trong bucket `recordings`: "<userId>/<fileName>".
 * Người dùng chỉ có quyền insert, nên tải lên không dùng `upsert` và mỗi lượt ghi dùng một tên file mới.
 */
export function recordingPath(userId: string, fileName: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)
    || !/^[A-Za-z0-9._-]+\.wav$/.test(fileName) || fileName.startsWith(".")) {
    throw new Error("Đường dẫn bản ghi không hợp lệ");
  }
  return `${userId}/${fileName}`;
}

export function isOwnRecordingPath(userId: string, path: string): boolean {
  const parts = path.split("/");
  if (parts.length !== 2 || parts[0] !== userId) return false;
  try {
    return recordingPath(userId, parts[1]) === path;
  } catch {
    return false;
  }
}

export function clampSignedUrlSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return MAX_SIGNED_URL_SECONDS;
  return Math.min(MAX_SIGNED_URL_SECONDS, Math.max(1, Math.floor(seconds)));
}

/**
 * Tạo URL ký (tối đa 1 giờ) cho một bản ghi của chính người dùng.
 * Chỉ gọi ở server với client dùng SUPABASE_SECRET_KEY: bucket `recordings` không có policy select cho
 * người dùng, nên đây là đường duy nhất để đọc bản ghi. `userId` phải lấy từ phiên đăng nhập đã xác thực,
 * không lấy từ request.
 */
export async function createRecordingSignedUrl(
  client: AppSupabaseClient,
  userId: string,
  path: string,
  expiresInSeconds = MAX_SIGNED_URL_SECONDS,
): Promise<string> {
  if (!isOwnRecordingPath(userId, path)) {
    throw new Error("Không được truy cập bản ghi của người khác");
  }
  const { data, error } = await client.storage.from(RECORDINGS_BUCKET)
    .createSignedUrl(path, clampSignedUrlSeconds(expiresInSeconds));
  if (error) throw new Error(error.message);
  return data.signedUrl;
}
