import "server-only";
import { validateLesson } from "@noidi/lesson-schema";
import { pgError, system } from "@/lib/db";
import { isValidObjectPath, MAX_OBJECT_BYTES, putObject } from "@/lib/storage/objects";

export type UploadDraftResult = { ok: true; version: number } | { ok: false; error: string };
const fail = (error: string): UploadDraftResult => ({ ok: false, error });

/** Đưa gói bài lên thành phiên bản mới (nháp). Ghi audio (và video nếu có) theo phiên bản rồi gọi `ingest_lesson_draft` trong cùng transaction. */
export async function uploadLessonDraft(
  slug: string,
  lesson: unknown,
  audio: Uint8Array,
  actor: { id: string; email: string },
  video?: Uint8Array | null,
): Promise<UploadDraftResult> {
  const record = lesson && typeof lesson === "object" ? lesson as { id?: unknown; media?: { audio?: unknown; video?: unknown } } : null;
  if (!validateLesson(lesson).ok || !record || record.id !== slug) return fail("Gói bài không đạt JSON Schema.");
  if (!audio.byteLength || audio.byteLength > MAX_OBJECT_BYTES.lessons) return fail("File audio không hợp lệ.");
  const file = typeof record.media?.audio === "string" ? record.media.audio : "audio.m4a";
  const videoFile = typeof record.media?.video === "string" ? record.media.video : null;
  if (videoFile !== null && (!video || !video.byteLength || video.byteLength > MAX_OBJECT_BYTES.lessons)) {
    return fail("File video không hợp lệ.");
  }
  try {
    const version = await system(async (db) => {
      await db.query("select pg_advisory_xact_lock(hashtext($1))", [slug]);
      const row = await db.one<{ version: number }>("select version from public.lesson where slug = $1 for update", [slug]);
      const next = (row?.version ?? 0) + 1;
      const objectPath = `${slug}/v${next}/${file}`;
      if (!isValidObjectPath("lessons", objectPath)) throw Object.assign(new Error("invalid_payload"), { code: "P0001" });
      await putObject("lessons", objectPath, audio, { overwrite: true });
      let videoObjectPath: string | null = null;
      if (videoFile !== null && video) {
        videoObjectPath = `${slug}/v${next}/${videoFile}`;
        if (!isValidObjectPath("lessons", videoObjectPath)) throw Object.assign(new Error("invalid_payload"), { code: "P0001" });
        await putObject("lessons", videoObjectPath, video, { overwrite: true });
      }
      await db.query("select public.ingest_lesson_draft($1::jsonb, $2::jsonb, $3, $4, $5)",
        [JSON.stringify(lesson), JSON.stringify({ audio: objectPath, video: videoObjectPath }), next, actor.id, actor.email]);
      return next;
    });
    return { ok: true, version };
  } catch (error) {
    const message = pgError(error).message ?? "";
    if (message.includes("stale_version")) return fail("Bài vừa được đưa lên ở nơi khác. Tải lại trang rồi thử lại.");
    if (message.includes("invalid_payload")) return fail("Gói bài không hợp lệ.");
    return fail("Không đưa lên được. Thử lại sau.");
  }
}
