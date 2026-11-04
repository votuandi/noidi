// Tạo lại audio + timestamp cho một bài seed (chỉ Windows, cần ffmpeg trong PATH).
//   node supabase/seed/tts/build-audio.mjs <slug>
// Đọc supabase/seed/lessons/<slug>/v1/lesson.json, đọc bằng TTS Windows (synthesize.ps1),
// mã hóa audio.m4a (AAC mono 64 kbps) và ghi lại mọi trường thời gian trong lesson.json:
// segments[].startMs/endMs, words[].s/e, vocab[].startMs/endMs, tests.mcq[].startMs/endMs,
// durationMs, wpm. Chữ trong lesson.json phải khớp từng từ TTS đọc ra (so sau khi bỏ dấu câu).
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const slug = process.argv[2];
if (!slug) {
  console.error("Cách dùng: node supabase/seed/tts/build-audio.mjs <slug>");
  process.exit(2);
}

const lessonDir = path.join(here, "..", "lessons", slug, "v1");
const lessonPath = path.join(lessonDir, "lesson.json");
const lesson = JSON.parse(readFileSync(lessonPath, "utf8"));
const work = mkdtempSync(path.join(tmpdir(), `noidi-tts-${slug}-`));

try {
  execFileSync(
    "powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(here, "synthesize.ps1"), "-Lesson", lessonPath, "-OutDir", work],
    { stdio: "inherit" },
  );
  execFileSync(
    "ffmpeg",
    ["-y", "-loglevel", "error", "-i", path.join(work, "speech.wav"), "-ac", "1", "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", path.join(lessonDir, lesson.media.audio)],
    { stdio: "inherit" },
  );
  const timings = JSON.parse(readFileSync(path.join(work, "timings.json"), "utf8").replace(/^﻿/, ""));
  applyTimings(lesson, timings);
  writeFileSync(lessonPath, `${JSON.stringify(lesson, null, 2)}\n`);
  console.log(`${slug}: ${lesson.durationMs} ms, ${lesson.wpm} wpm`);
} finally {
  rmSync(work, { recursive: true, force: true });
}

function norm(text) {
  return text.toLowerCase().replace(/[^a-z0-9']/g, "");
}

function applyTimings(lesson, timings) {
  const byId = new Map([timings.segments].flat().map((s) => [s.id, s]));
  let wordCount = 0;
  for (const seg of lesson.segments) {
    const t = byId.get(seg.id);
    const spoken = [t.words].flat();
    if (spoken.length !== seg.words.length) {
      throw new Error(`${seg.id}: TTS đọc ${spoken.length} từ, lesson.json có ${seg.words.length} (${spoken.map((w) => w.t).join(" | ")})`);
    }
    seg.startMs = t.startMs;
    seg.endMs = t.endMs;
    seg.words.forEach((w, i) => {
      if (norm(w.t) !== norm(spoken[i].t)) throw new Error(`${seg.id}: từ ${i} "${w.t}" ≠ TTS "${spoken[i].t}"`);
      w.s = spoken[i].s;
      w.e = spoken[i].e;
    });
    wordCount += seg.words.length;
  }

  const segById = new Map(lesson.segments.map((s) => [s.id, s]));
  for (const v of lesson.vocab) {
    const seg = segById.get(v.segmentId);
    const terms = v.term.split(/\s+/).map(norm);
    const start = seg.words.findIndex((_, i) => terms.every((term, k) => norm(seg.words[i + k]?.t ?? "") === term));
    if (start < 0) throw new Error(`vocab "${v.term}" không có trong ${v.segmentId}`);
    v.startMs = seg.words[start].s;
    v.endMs = seg.words[start + terms.length - 1].e;
  }
  for (const q of lesson.tests.mcq) {
    const seg = segById.get(q.segmentId);
    q.startMs = seg.startMs;
    q.endMs = seg.endMs;
  }

  lesson.durationMs = timings.durationMs;
  lesson.wpm = Math.round((wordCount * 60000) / timings.durationMs);
}
