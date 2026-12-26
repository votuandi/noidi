import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { playerCopy } from "../../../content/player";

vi.mock("@/content/player", async () => await import("../../../content/player"));
vi.mock("@/features/library/filters", async () => await import("../../library/filters"));

import { loopRange, nextSpeed, pressAB, segmentIndexAt, type PlayerLesson } from "../controls";
import { HIDE_VIDEO_STORAGE_KEY, LessonPlayer, parseHideVideo } from "./lesson-player";

const BASE_LESSON: Pick<PlayerLesson, "audioUrl" | "videoUrl" | "durationMs" | "segments" | "annotated"> = {
  audioUrl: "/api/media/lessons/demo/v1/audio.m4a",
  videoUrl: null,
  durationMs: 12000,
  annotated: true,
  segments: [
    {
      id: "s1",
      speaker: "A",
      speakerLabel: "Mai",
      startMs: 0,
      endMs: 6000,
      text: "Good morning everyone.",
      vi: "Chào buổi sáng mọi người.",
      words: [
        { t: "Good", s: 0, e: 1500, stress: true, weak: false, linkNext: false, ipa: "ˈɡʊd" },
        { t: "morning", s: 1500, e: 3500, stress: true, weak: false, linkNext: false, ipa: "ˈmɔːrnɪŋ" },
        { t: "everyone.", s: 3500, e: 6000, stress: true, weak: false, linkNext: false, ipa: "ˈevriwʌn" },
      ],
    },
    {
      id: "s2",
      speaker: "A",
      speakerLabel: "Mai",
      startMs: 6000,
      endMs: 12000,
      text: "Let us review the sprint.",
      vi: "Cùng xem lại sprint nhé.",
      words: [
        { t: "Let", s: 6000, e: 7500, stress: false, weak: false, linkNext: true, ipa: "lɛt" },
        { t: "us", s: 7500, e: 9000, stress: false, weak: true, linkNext: false, ipa: "əs" },
        { t: "review", s: 9000, e: 10500, stress: true, weak: false, linkNext: false, ipa: "rɪˈvjuː" },
        { t: "the", s: 10500, e: 11000, stress: false, weak: true, linkNext: false, ipa: "ðə" },
        { t: "sprint.", s: 11000, e: 12000, stress: true, weak: false, linkNext: false, ipa: "sprɪnt" },
      ],
    },
  ],
};

describe("LessonPlayer", () => {
  it("render <video playsInline> không có controls native và nút Ẩn video khi bài có videoUrl", () => {
    const html = renderToStaticMarkup(
      <LessonPlayer
        lesson={{ ...BASE_LESSON, videoUrl: "/api/media/lessons/demo/v1/video.mp4" }}
      />,
    );

    const videoMatches = html.match(/<video\b[^>]*>/g) ?? [];
    expect(videoMatches).toHaveLength(1);
    expect(html).not.toContain("<audio");

    const videoTag = videoMatches[0];
    expect(videoTag).toContain('playsInline=""');
    expect(videoTag).toContain('disablePictureInPicture=""');
    expect(videoTag).toContain('controlsList="nodownload nofullscreen"');
    expect(videoTag).not.toMatch(/\scontrols(?:=|\s|>)/);

    expect(html).toContain(playerCopy.hideVideo);
    expect(html).not.toContain(playerCopy.showVideo);
    expect(html).toContain(playerCopy.repeat);
    expect(html).toContain('type="range"');
    expect(html).toContain("0.75×");
    expect(html).toContain("1.25×");
  });

  it("giữ <video> mounted trong khung ẩn aria-hidden và đổi nút thành Hiện video khi ẩn video", () => {
    const html = renderToStaticMarkup(
      <LessonPlayer
        lesson={{ ...BASE_LESSON, videoUrl: "/api/media/lessons/demo/v1/video.mp4" }}
        initialVideoHidden
      />,
    );

    expect(html).toContain("<video");
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("h-0 w-0 overflow-hidden opacity-0 pointer-events-none");
    expect(html).toContain(playerCopy.showVideo);
    expect(html).toContain('aria-pressed="true"');
  });

  it("render <audio> và không hiển thị nút Ẩn/Hiện video khi bài không có videoUrl", () => {
    const html = renderToStaticMarkup(<LessonPlayer lesson={BASE_LESSON} />);

    expect(html).toContain("<audio");
    expect(html).not.toContain("<video");
    expect(html).not.toContain(playerCopy.hideVideo);
    expect(html).not.toContain(playerCopy.showVideo);
  });

  it("lưu/đọc khóa hideVideo và giữ logic tốc độ, lặp câu, tua vị trí nhất quán", () => {
    expect(HIDE_VIDEO_STORAGE_KEY).toBe("noidi.player.hideVideo");
    expect(parseHideVideo("1")).toBe(true);
    expect(parseHideVideo("0")).toBe(false);
    expect(parseHideVideo(null)).toBe(false);

    expect(nextSpeed(1)).toBe(1.1);
    expect(segmentIndexAt(BASE_LESSON.segments, 6500)).toBe(1);
    expect(loopRange({ kind: "sentence" }, BASE_LESSON.segments, 0)).toEqual({
      startMs: 0,
      endMs: 6000,
    });
    const ab = pressAB(pressAB({ kind: "none" }, 0), 1);
    expect(loopRange(ab, BASE_LESSON.segments, 0)).toEqual({
      startMs: 0,
      endMs: 12000,
    });
  });
});
