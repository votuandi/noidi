import { createHmac, timingSafeEqual } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { parseRange } from "../../features/admin/audio-files";
import {
  s3ConfigFromEnv,
  s3DeleteObject,
  s3GetObjectBytes,
  s3GetObjectResponse,
  s3ListObjects,
  s3PutObject,
} from "./s3.mjs";

/**
 * Kho file thay Supabase Storage. Hai kho:
 *   * `lessons`  — công khai, đọc qua /media/lessons/<đường dẫn> (route handler, hỗ trợ Range). Chỉ server/script ghi.
 *   * `recordings` — riêng tư, "<user_id>/<tên file>.wav"; đọc bằng URL ký ≤ 1 giờ (createRecordingSignedUrl).
 * Driver: `local` (thư mục STORAGE_DIR, mặc định .storage/) hoặc `s3` (S3-compatible như Cloudflare R2) qua STORAGE_DRIVER.
 */
export type Bucket = "lessons" | "recordings";
export type StorageDriver = "local" | "s3";
export const BUCKETS: readonly Bucket[] = ["lessons", "recordings"];

export function storageDriver(value: string | undefined = process.env.STORAGE_DRIVER): StorageDriver {
  if (value === undefined || value === "" || value === "local") return "local";
  if (value === "s3") return "s3";
  throw new Error(`STORAGE_DRIVER không hợp lệ: "${value}" (chỉ hỗ trợ "local" hoặc "s3")`);
}

const CONTENT_TYPES: Record<string, string> = {
  ".m4a": "audio/mp4", ".mp3": "audio/mpeg", ".mp4": "video/mp4", ".json": "application/json", ".wav": "audio/wav",
};
const ALLOWED: Record<Bucket, string[]> = { lessons: [".m4a", ".mp3", ".mp4", ".json"], recordings: [".wav"] };
export const MAX_OBJECT_BYTES: Record<Bucket, number> = { lessons: 50 * 1024 * 1024, recordings: 10 * 1024 * 1024 };

/** Đường dẫn object hợp lệ: các đoạn [A-Za-z0-9._-], không đoạn rỗng, không bắt đầu bằng dấu chấm, đuôi được phép. */
export function isValidObjectPath(bucket: Bucket, objectPath: string): boolean {
  if (objectPath.length > 512) return false;
  const parts = objectPath.split("/");
  if (!parts.every((part) => /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(part))) return false;
  return ALLOWED[bucket].includes(path.extname(objectPath).toLowerCase());
}

export function contentTypeOf(objectPath: string): string {
  return CONTENT_TYPES[path.extname(objectPath).toLowerCase()] ?? "application/octet-stream";
}

export function storageRoot(): string {
  const dir = process.env.STORAGE_DIR || ".storage";
  return path.resolve(/* turbopackIgnore: true */ process.cwd(), dir);
}

function objectFile(bucket: Bucket, objectPath: string): string {
  if (!isValidObjectPath(bucket, objectPath)) throw new Error("Đường dẫn object không hợp lệ");
  return path.join(storageRoot(), bucket, ...objectPath.split("/"));
}

/** URL công khai của file bài học (đường dẫn trong lesson.media). */
export function lessonMediaUrl(objectPath: string): string {
  if (!isValidObjectPath("lessons", objectPath)) throw new Error("Đường dẫn media không hợp lệ");
  return `/media/lessons/${objectPath.split("/").map(encodeURIComponent).join("/")}`;
}

export async function putObject(bucket: Bucket, objectPath: string, data: Uint8Array, { overwrite = false } = {}): Promise<void> {
  if (data.byteLength > MAX_OBJECT_BYTES[bucket]) throw new Error("File quá lớn");
  if (!isValidObjectPath(bucket, objectPath)) throw new Error("Đường dẫn object không hợp lệ");
  if (storageDriver() === "s3") {
    await s3PutObject(s3ConfigFromEnv(), `${bucket}/${objectPath}`, data, contentTypeOf(objectPath), { overwrite });
    return;
  }
  const file = objectFile(bucket, objectPath);
  await mkdir(path.dirname(file), { recursive: true });
  // recordings: không ghi đè (mỗi lượt ghi một tên file mới), giống quyền "chỉ thêm" thời Supabase.
  await writeFile(file, data, { flag: overwrite ? "w" : "wx" });
}

export async function deleteObject(bucket: Bucket, objectPath: string): Promise<void> {
  if (!isValidObjectPath(bucket, objectPath)) throw new Error("Đường dẫn object không hợp lệ");
  if (storageDriver() === "s3") {
    await s3DeleteObject(s3ConfigFromEnv(), `${bucket}/${objectPath}`);
    return;
  }
  await rm(objectFile(bucket, objectPath), { force: true });
}

function ignoreMissing(error: NodeJS.ErrnoException): null {
  if (error.code === "ENOENT" || error.code === "ENOTDIR") return null;
  throw error;
}

/** Đọc trọn một object vào bộ nhớ; null khi không tồn tại. */
export async function readObjectBytes(bucket: Bucket, objectPath: string): Promise<Uint8Array | null> {
  if (!isValidObjectPath(bucket, objectPath)) return null;
  if (storageDriver() === "s3") return s3GetObjectBytes(s3ConfigFromEnv(), `${bucket}/${objectPath}`);
  const file = objectFile(bucket, objectPath);
  const info = await lstat(file).catch(ignoreMissing);
  return info?.isFile() ? new Uint8Array(await readFile(file)) : null;
}

/**
 * Liệt kê mọi object trong "thư mục" `prefix` (ví dụ "<user_id>/"), trả về đường dẫn tương đối so với bucket.
 * Prefix luôn được hiểu là thư mục trọn vẹn, nên "abc" không khớp "abcd/x.wav".
 */
export async function listObjects(bucket: Bucket, prefix: string): Promise<string[]> {
  const dir = prefix.replace(/\/$/, "");
  if (!dir.split("/").every((part) => /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(part))) {
    throw new Error("Tiền tố object không hợp lệ");
  }
  if (storageDriver() === "s3") {
    const keys = await s3ListObjects(s3ConfigFromEnv(), `${bucket}/${dir}/`);
    return keys.map((key) => key.slice(bucket.length + 1)).filter((key) => isValidObjectPath(bucket, key));
  }
  const root = path.join(storageRoot(), bucket);
  const entries = await readdir(path.join(root, ...dir.split("/")), { recursive: true, withFileTypes: true }).catch(ignoreMissing);
  return (entries ?? [])
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
    .filter((objectPath) => isValidObjectPath(bucket, objectPath))
    .sort();
}

/** Trả file như một Response (200/206/404/416), dùng cho route /media. */
export async function objectResponse(bucket: Bucket, objectPath: string, rangeHeader: string | null, cacheControl: string): Promise<Response> {
  const headers = { "Accept-Ranges": "bytes", "Cache-Control": cacheControl, "X-Content-Type-Options": "nosniff" };
  if (!isValidObjectPath(bucket, objectPath)) return new Response(null, { status: 404, headers });
  if (storageDriver() === "s3") {
    return s3GetObjectResponse(s3ConfigFromEnv(), `${bucket}/${objectPath}`, {
      rangeHeader,
      cacheControl,
      contentType: contentTypeOf(objectPath),
    });
  }
  const file = objectFile(bucket, objectPath);
  const info = await lstat(file).catch(() => null);
  if (!info?.isFile()) return new Response(null, { status: 404, headers });
  const range = parseRange(rangeHeader, info.size);
  if (range === "invalid") return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${info.size}` } });
  const start = range?.start ?? 0, end = range?.end ?? info.size - 1;
  const body = info.size ? Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream<Uint8Array> : null;
  return new Response(body, { status: range ? 206 : 200, headers: {
    ...headers, "Content-Type": contentTypeOf(objectPath), "Content-Length": String(range ? end - start + 1 : info.size),
    ...(range ? { "Content-Range": `bytes ${start}-${end}/${info.size}` } : {}),
  } });
}

// URL ký --------------------------------------------------------------------------------------

function signingKey(): Buffer {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("Thiếu AUTH_SECRET (≥ 32 ký tự, xem .env.example)");
  return createHmac("sha256", secret).update("noidi:storage-url").digest();
}

function signature(bucket: Bucket, objectPath: string, expires: number): string {
  return createHmac("sha256", signingKey()).update(`${bucket}/${objectPath}:${expires}`).digest("hex");
}

export function signObjectUrl(bucket: Bucket, objectPath: string, seconds: number, now = Date.now()): string {
  const expires = Math.floor(now / 1000) + seconds;
  const encoded = objectPath.split("/").map(encodeURIComponent).join("/");
  return `/media/${bucket}/${encoded}?expires=${expires}&sig=${signature(bucket, objectPath, expires)}`;
}

export function verifyObjectSignature(bucket: Bucket, objectPath: string, expires: string | null, sig: string | null, now = Date.now()): boolean {
  if (!expires || !sig || !/^\d{1,12}$/.test(expires) || !/^[0-9a-f]{64}$/.test(sig)) return false;
  if (Number(expires) * 1000 < now) return false;
  const expected = Buffer.from(signature(bucket, objectPath, Number(expires)), "hex");
  return timingSafeEqual(expected, Buffer.from(sig, "hex"));
}
