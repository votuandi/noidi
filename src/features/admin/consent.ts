import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export const MAX_WAV_BYTES = 60 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const MAX_CONSENT_BYTES = 10 * 1024 * 1024;

export type ConsentRecord = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  speakerName: string;
  uploadedAt: string;
};

export type ConsentStatus =
  | { ok: true; record: ConsentRecord }
  | { ok: false; record: ConsentRecord | null; error: string };

const ALLOWED_EXTS = [".pdf", ".png", ".jpg", ".jpeg", ".webp"] as const;
type AllowedExt = (typeof ALLOWED_EXTS)[number];

const MIME_BY_EXT: Record<AllowedExt, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

const CONSENT_NAME_RE = /^consent\.(pdf|png|jpg|jpeg|webp)$/;
const SHA256_RE = /^[0-9a-f]{64}$/;

function hasAscii(bytes: Uint8Array, offset: number, text: string): boolean {
  if (bytes.length < offset + text.length) return false;
  for (let i = 0; i < text.length; i += 1) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

export function validateWavFile(bytes: Uint8Array): { ok: true } | { ok: false; error: string } {
  if (bytes.length === 0) return { ok: false, error: "File audio WAV bị rỗng." };
  if (bytes.length > MAX_WAV_BYTES) return { ok: false, error: "File audio vượt quá giới hạn 60 MB." };
  if (bytes.length < 12 || !hasAscii(bytes, 0, "RIFF") || !hasAscii(bytes, 8, "WAVE")) {
    return { ok: false, error: "File audio không đúng định dạng WAV (thiếu header RIFF/WAVE)." };
  }
  return { ok: true };
}

const ALLOWED_VIDEO_EXTS = [".mp4", ".mov", ".webm", ".mkv"] as const;
export type AllowedVideoExt = (typeof ALLOWED_VIDEO_EXTS)[number];

const VIDEO_MIME_BY_EXT: Record<AllowedVideoExt, string> = {
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
};

function matchesVideoMagic(ext: AllowedVideoExt, bytes: Uint8Array): boolean {
  if (ext === ".mp4" || ext === ".mov") {
    return bytes.length >= 8 && hasAscii(bytes, 4, "ftyp");
  }
  if (ext === ".webm" || ext === ".mkv") {
    return (
      bytes.length >= 4 &&
      bytes[0] === 0x1a &&
      bytes[1] === 0x45 &&
      bytes[2] === 0xdf &&
      bytes[3] === 0xa3
    );
  }
  return false;
}

export function validateVideoFile(
  fileName: string,
  bytes: Uint8Array,
): { ok: true; ext: AllowedVideoExt; mimeType: string } | { ok: false; error: string } {
  if (!fileName || fileName.includes("/") || fileName.includes("\\") || fileName.includes("..")) {
    return { ok: false, error: "Tên file video không hợp lệ." };
  }
  if (bytes.length === 0) return { ok: false, error: "File video bị rỗng." };
  if (bytes.length > MAX_VIDEO_BYTES) return { ok: false, error: "File video vượt quá giới hạn 50 MB." };
  const ext = path.extname(fileName).toLowerCase() as AllowedVideoExt;
  if (!ALLOWED_VIDEO_EXTS.includes(ext)) {
    return { ok: false, error: "File video chỉ nhận định dạng MP4, MOV, WebM hoặc MKV." };
  }
  if (!matchesVideoMagic(ext, bytes)) {
    return { ok: false, error: "Nội dung file video không khớp định dạng (magic bytes không hợp lệ)." };
  }
  return { ok: true, ext, mimeType: VIDEO_MIME_BY_EXT[ext] };
}

function matchesMagic(ext: AllowedExt, bytes: Uint8Array): boolean {
  if (ext === ".pdf") return hasAscii(bytes, 0, "%PDF-");
  if (ext === ".png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (ext === ".jpg" || ext === ".jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (ext === ".webp") {
    return bytes.length >= 12 && hasAscii(bytes, 0, "RIFF") && hasAscii(bytes, 8, "WEBP");
  }
  return false;
}

export function validateConsentFile(
  fileName: string,
  bytes: Uint8Array,
): { ok: true; ext: AllowedExt; mimeType: string } | { ok: false; error: string } {
  if (!fileName || fileName.includes("/") || fileName.includes("\\") || fileName.includes("..")) {
    return { ok: false, error: "Tên file đồng ý không hợp lệ." };
  }
  if (bytes.length === 0) return { ok: false, error: "File đồng ý bị rỗng." };
  if (bytes.length > MAX_CONSENT_BYTES) return { ok: false, error: "File đồng ý vượt quá giới hạn 10 MB." };
  const ext = path.extname(fileName).toLowerCase() as AllowedExt;
  if (!ALLOWED_EXTS.includes(ext)) {
    return { ok: false, error: "File đồng ý chỉ nhận định dạng PDF, PNG, JPG, JPEG hoặc WEBP." };
  }
  if (!matchesMagic(ext, bytes)) {
    return { ok: false, error: "Nội dung file đồng ý không khớp định dạng (magic bytes không hợp lệ)." };
  }
  return { ok: true, ext, mimeType: MIME_BY_EXT[ext] };
}

function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export async function writeConsent(
  folder: string,
  input: { ext: AllowedExt; mimeType: string; bytes: Uint8Array; speakerName: string },
): Promise<ConsentRecord> {
  const speakerName = input.speakerName.trim();
  if (!speakerName || speakerName.length > 80) {
    throw new Error("Tên người nói phải dài 1–80 ký tự.");
  }
  const consentDir = path.join(folder, "consent");
  await mkdir(consentDir, { recursive: true });
  const fileName = `consent${input.ext}`;
  const target = path.join(consentDir, fileName);

  for (const oldExt of ALLOWED_EXTS) {
    if (oldExt !== input.ext) {
      await unlink(path.join(consentDir, `consent${oldExt}`)).catch(() => undefined);
    }
  }

  await writeFile(target, input.bytes);
  const record: ConsentRecord = {
    fileName,
    mimeType: input.mimeType,
    sizeBytes: input.bytes.length,
    sha256: sha256Hex(input.bytes),
    speakerName,
    uploadedAt: new Date().toISOString(),
  };
  await writeFile(path.join(consentDir, "consent.json"), JSON.stringify(record, null, 2) + "\n", "utf8");
  return record;
}

export async function readConsentStatus(folder: string): Promise<ConsentStatus> {
  const consentDir = path.join(folder, "consent");
  const metaPath = path.join(consentDir, "consent.json");
  let raw: unknown;
  try {
    const info = await lstat(metaPath);
    if (!info.isFile()) return { ok: false, record: null, error: "Không đọc được consent/consent.json." };
    raw = JSON.parse(await readFile(metaPath, "utf8"));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") {
      return { ok: false, record: null, error: "Thiếu file đồng ý của người nói — bắt buộc trước khi đóng gói và xuất bản." };
    }
    return { ok: false, record: null, error: "Không đọc được consent/consent.json." };
  }

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, record: null, error: "Nội dung consent/consent.json không hợp lệ." };
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.fileName !== "string" ||
    !CONSENT_NAME_RE.test(obj.fileName) ||
    typeof obj.mimeType !== "string" ||
    typeof obj.sizeBytes !== "number" ||
    !Number.isInteger(obj.sizeBytes) ||
    obj.sizeBytes <= 0 ||
    typeof obj.sha256 !== "string" ||
    !SHA256_RE.test(obj.sha256) ||
    typeof obj.speakerName !== "string" ||
    !obj.speakerName.trim() ||
    typeof obj.uploadedAt !== "string"
  ) {
    return { ok: false, record: null, error: "Dữ liệu consent/consent.json thiếu hoặc sai định dạng." };
  }

  const record: ConsentRecord = {
    fileName: obj.fileName,
    mimeType: obj.mimeType,
    sizeBytes: obj.sizeBytes,
    sha256: obj.sha256,
    speakerName: obj.speakerName,
    uploadedAt: obj.uploadedAt,
  };

  const filePath = path.join(consentDir, record.fileName);
  try {
    const fileInfo = await lstat(filePath);
    if (!fileInfo.isFile()) {
      return { ok: false, record, error: `Không tìm thấy file đồng ý consent/${record.fileName}.` };
    }
    const bytes = await readFile(filePath);
    if (sha256Hex(bytes) !== record.sha256) {
      return { ok: false, record, error: "File đồng ý không khớp sha256 — cần tải lại file đồng ý." };
    }
  } catch {
    return { ok: false, record, error: `Không tìm thấy file đồng ý consent/${record.fileName}.` };
  }

  return { ok: true, record };
}
