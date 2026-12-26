import path from "node:path";
import { isValidSlug } from "./content-dir";

export function resolveAudioFile(root: string, slug: string, name: string): { file: string; type: "audio/mp4" | "audio/wav" | "video/mp4" } | null {
  if (!isValidSlug(slug)) return null;
  if (name === "audio.m4a" || name === "audio.wav") {
    return { file: path.join(root, slug, "audio", name), type: name === "audio.m4a" ? "audio/mp4" : "audio/wav" };
  }
  if (name === "video.mp4") {
    return { file: path.join(root, slug, "audio", "video.mp4"), type: "video/mp4" };
  }
  const preview = /^preview-([0-9a-f]{16})\.wav$/.exec(name);
  return preview ? { file: path.join(root, slug, ".pipeline", "previews", `${preview[1]}.wav`), type: "audio/wav" } : null;
}

export function parseRange(header: string | null, size: number): { start: number; end: number } | null | "invalid" {
  if (header === null) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2]) || size <= 0) return "invalid";
  if (!match[1]) {
    const length = Number(match[2]);
    if (!Number.isSafeInteger(length) || length <= 0) return "invalid";
    return { start: Math.max(0, size - length), end: size - 1 };
  }
  const start = Number(match[1]), end = match[2] ? Number(match[2]) : size - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= size || end < start || end >= size) return "invalid";
  return { start, end };
}
