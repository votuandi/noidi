import { expect, it } from "vitest";
import { audioState, formatClock, parseAudioTranscript } from "./audio-state";
import { scriptContentHash } from "./script-state";

const script = { lines: [{ text: "Hi." }] };
const raw = { provider: "fake", voices: { A: "en-US-AvaNeural" }, ratePct: 0, turnPauseMs: 400, sentencePauseMs: 250,
  sampleRate: 24000, cefr: "B1", wpmRange: [130, 150], scriptSha256: scriptContentHash(script), durationMs: 500,
  speechMs: 500, wordCount: 1, wpm: 120, lufs: -16.1, truePeak: -2.3, characters: 3, warnings: [],
  lines: [{ id: "s1", speaker: "A", text: "Hi.", startMs: 0, endMs: 500, words: [{ t: "Hi", s: 50, e: 350 }] }], createdAt: "2026-11-06T00:00:00Z", status: "draft" };
it("đủ sáu trạng thái audio", () => {
  const view = parseAudioTranscript(raw)!;
  expect(view).not.toBeNull();
  expect(audioState(null, null, script, false)).toBe("missing");
  expect(audioState(raw, null, script, true)).toBe("invalid");
  expect(audioState(raw, view, script, false)).toBe("invalid");
  expect(audioState(raw, view, { lines: [] }, true)).toBe("stale");
  expect(audioState(raw, view, script, true)).toBe("draft");
  const approved = { ...raw, status: "approved", approval: { by: "test", at: raw.createdAt, sha256: scriptContentHash(raw) } };
  expect(audioState(approved, parseAudioTranscript(approved), script, true)).toBe("approved");
  const modified = { ...approved, ratePct: 5 };
  expect(audioState(modified, parseAudioTranscript(modified), script, true)).toBe("modified");
});
it("kiểm từng nhóm trường và thời gian", () => {
  for (const invalid of [{ ...raw, sampleRate: "24000" }, { ...raw, voices: [] }, { ...raw, warnings: [{}] },
    { ...raw, lines: [{ ...raw.lines[0], words: [{ t: "Hi", s: -1, e: 10 }] }] }, { ...raw, lufs: Infinity },
    { ...raw, video: { file: "other.mp4", codec: "h264", width: 1280, height: 720, durationMs: 500, avOffsetMs: 0 } },
    { ...raw, video: { file: "video.mp4", codec: "h264", width: 0, height: 720, durationMs: 500, avOffsetMs: 0 } },
    { ...raw, video: { file: "video.mp4", codec: "h264", width: 1280, height: 720, durationMs: 500, avOffsetMs: -5 } }]) {
    expect(parseAudioTranscript(invalid)).toBeNull();
  }
  const withVideo = parseAudioTranscript({
    ...raw,
    video: { file: "video.mp4", codec: "h264", width: 1280, height: 720, durationMs: 500, avOffsetMs: 12 },
  });
  expect(withVideo?.video).toEqual({ file: "video.mp4", codec: "h264", width: 1280, height: 720, durationMs: 500, avOffsetMs: 12 });
  expect(formatClock(3240)).toBe("0:03,2");
  expect(formatClock(60000)).toBe("1:00,0");
});
it("hash khớp content_hash của Python", () => {
  expect(scriptContentHash({ provider: "fake", lufs: -16.1, voices: { A: "en-IN-NeerjaNeural" }, status: "draft" }))
    .toBe("b7284c55316e8243442f7b4d2d7975c0bf37184ed62b800c21e0291d49fce910");
});
