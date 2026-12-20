import { describe, expect, it } from "vitest";
import {
  buildCommutePlaylist,
  MAX_LOW_SHADOW_CLIPS,
  type CommuteLessonInput,
  type CommuteLowShadowInput,
} from "./playlist";

function makeLesson(slug: string, overrides: Partial<CommuteLessonInput> = {}): CommuteLessonInput {
  return {
    lessonId: `id-${slug}`,
    lessonSlug: slug,
    title: `Bài ${slug}`,
    situation: `Tình huống ${slug}`,
    topic: "work",
    audioUrl: `/api/lessons/${slug}/audio`,
    durationMs: 60_000,
    segments: [
      { id: "s1", startMs: 0, endMs: 3000, text: "Hello team.", vi: "Chào cả nhóm." },
      { id: "s2", startMs: 3200, endMs: 6500, text: "Let's start.", vi: "Bắt đầu nhé." },
    ],
    ...overrides,
  };
}

function makeClip(slug: string, segId: string, score = 62): CommuteLowShadowInput {
  return {
    lessonId: `id-${slug}`,
    lessonSlug: slug,
    lessonTitle: `Bài ${slug}`,
    audioUrl: `/api/lessons/${slug}/audio`,
    segment: {
      id: segId,
      startMs: 1000,
      endMs: 4200,
      text: `Sentence ${segId}`,
      vi: null,
    },
    score,
  };
}

describe("buildCommutePlaylist", () => {
  it("orders recent -> week -> low_shadow and deduplicates by lessonSlug", () => {
    const tracks = buildCommutePlaylist({
      recentLessons: [makeLesson("standup")],
      weekLessons: [makeLesson("standup"), makeLesson("client-call")],
      lowShadowClips: [
        makeClip("standup", "s1", 58),
        makeClip("standup", "s1", 65),
        makeClip("client-call", "s2", 70),
      ],
      fallbackLessons: [makeLesson("fallback-1")],
    });

    expect(tracks.map((t) => [t.category, t.id])).toEqual([
      ["recent", "lesson:standup"],
      ["week", "lesson:client-call"],
      ["low_shadow", "clip:standup:s1"],
      ["low_shadow", "clip:client-call:s2"],
    ]);
    // Không thêm fallback khi đã có bài recent/week
    expect(tracks.some((t) => t.category === "suggested")).toBe(false);
  });

  it("caps low shadow clips at MAX_LOW_SHADOW_CLIPS", () => {
    const clips = Array.from({ length: 12 }, (_, i) => makeClip("standup", `s${i + 1}`, 50 + i));
    const tracks = buildCommutePlaylist({
      recentLessons: [makeLesson("standup")],
      weekLessons: [],
      lowShadowClips: clips,
      fallbackLessons: [],
    });

    const lowClips = tracks.filter((t) => t.category === "low_shadow");
    expect(lowClips).toHaveLength(MAX_LOW_SHADOW_CLIPS);
  });

  it("falls back to suggested lessons when user has no recent or week lessons", () => {
    const tracks = buildCommutePlaylist({
      recentLessons: [],
      weekLessons: [],
      lowShadowClips: [],
      fallbackLessons: [makeLesson("intro-a2"), makeLesson("intro-a2"), makeLesson("meeting-b1")],
    });

    expect(tracks.map((t) => [t.category, t.lessonSlug])).toEqual([
      ["suggested", "intro-a2"],
      ["suggested", "meeting-b1"],
    ]);
  });

  it("skips lessons or clips with empty audioUrl or invalid clip range", () => {
    const tracks = buildCommutePlaylist({
      recentLessons: [makeLesson("no-audio", { audioUrl: "   " })],
      weekLessons: [],
      lowShadowClips: [
        {
          ...makeClip("standup", "bad"),
          segment: { id: "bad", startMs: 5000, endMs: 5000, text: "Bad", vi: null },
        },
      ],
      fallbackLessons: [makeLesson("valid-fallback")],
    });

    expect(tracks).toHaveLength(1);
    expect(tracks[0]?.lessonSlug).toBe("valid-fallback");
    expect(tracks[0]?.category).toBe("suggested");
  });
});
