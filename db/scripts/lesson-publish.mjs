// Ghi một gói đã kiểm schema thành phiên bản nháp, chỉ chạy bằng owner CLI.
import fs from "node:fs";
import path from "node:path";
import Ajv from "ajv";
import { connect, main, putStorageObject, ROOT } from "./lib.mjs";

await main(async () => {
  const [lessonFile, audioFile, videoFileArg] = process.argv.slice(2);
  if (!lessonFile || !audioFile) throw new Error("Cần <lesson.json> <audio.m4a> [video.mp4].");
  const lesson = JSON.parse(fs.readFileSync(lessonFile, "utf8"));
  const validate = new Ajv({ allErrors: true, strict: true, allowUnionTypes: true }).compile(
    JSON.parse(fs.readFileSync(path.join(ROOT, "packages/lesson-schema/lesson.schema.json"), "utf8")));
  if (!validate(lesson)) throw new Error("Gói bài không đạt JSON Schema.");
  const info = fs.statSync(audioFile);
  if (!info.isFile() || info.size === 0 || info.size > 50 * 1024 * 1024) throw new Error("File audio không hợp lệ.");
  const bytes = fs.readFileSync(audioFile);
  let videoBytes = null;
  const videoName = typeof lesson.media?.video === "string" ? lesson.media.video : null;
  if (videoName) {
    const videoFile = videoFileArg || path.join(path.dirname(audioFile), videoName);
    const vInfo = fs.statSync(videoFile);
    if (!vInfo.isFile() || vInfo.size === 0 || vInfo.size > 50 * 1024 * 1024) throw new Error("File video không hợp lệ.");
    videoBytes = fs.readFileSync(videoFile);
  }
  const client = await connect();
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [lesson.id]);
    const { rows } = await client.query("select version from public.lesson where slug = $1 for update", [lesson.id]);
    const next = (rows[0]?.version ?? 0) + 1;
    const audio = `${lesson.id}/v${next}/${lesson.media.audio}`;
    await putStorageObject("lessons", audio, bytes, "audio/mp4");
    let video = null;
    if (videoName && videoBytes) {
      video = `${lesson.id}/v${next}/${videoName}`;
      await putStorageObject("lessons", video, videoBytes, "video/mp4");
    }
    await client.query("select public.ingest_lesson_draft($1::jsonb, $2::jsonb, $3, null, null)",
      [JSON.stringify(lesson), JSON.stringify({ audio, video }), next]);
    await client.query("commit");
    console.log(`ĐẠT  ${lesson.id} → phiên bản v${next} (nháp)`);
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally { await client.end(); }
});
