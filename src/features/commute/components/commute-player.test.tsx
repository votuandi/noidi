import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { commuteCopy } from "../../../content/commute";
import type { CommuteDailyGoal, CommuteTrack } from "../playlist";
import {
  CommutePlayer,
  DEFAULT_COMMUTE_PREFS,
  formatCommuteTime,
  parseCommutePrefs,
} from "./commute-player";

const SAMPLE_TRACKS: CommuteTrack[] = [
  {
    id: "lesson:standup-delay-b1",
    kind: "lesson",
    category: "recent",
    lessonId: "l-1",
    lessonSlug: "standup-delay-b1",
    title: "Báo trễ tiến độ trong họp standup",
    subtitle: "Cập nhật tiến độ với nhóm sản phẩm",
    audioUrl: "/media/lessons/standup-delay-b1.mp3",
    durationMs: 95_000,
    startMs: 0,
    endMs: 95_000,
    segments: [
      {
        id: "s1",
        startMs: 0,
        endMs: 4000,
        text: "Morning everyone, quick update from my side.",
        vi: "Chào mọi người, mình cập nhật nhanh nhé.",
      },
    ],
  },
  {
    id: "clip:standup-delay-b1:s2",
    kind: "clip",
    category: "low_shadow",
    lessonId: "l-1",
    lessonSlug: "standup-delay-b1",
    title: "Báo trễ tiến độ trong họp standup",
    subtitle: "We might need one more day to verify the migration.",
    audioUrl: "/media/lessons/standup-delay-b1.mp3",
    durationMs: 3800,
    startMs: 4200,
    endMs: 8000,
    segments: [
      {
        id: "s2",
        startMs: 4200,
        endMs: 8000,
        text: "We might need one more day to verify the migration.",
        vi: "Chúng ta có thể cần thêm một ngày để kiểm tra migration.",
      },
    ],
    score: 64,
  },
];

const SAMPLE_GOAL: CommuteDailyGoal = {
  minutes: 8,
  commuteMinutes: 3,
  commuteSeconds: 200,
  dailyGoalMinutes: 15,
};

describe("CommutePlayer", () => {
  it("renders a single playsInline audio element, daily goal card, repeat switch, gap & speed controls", () => {
    const html = renderToStaticMarkup(
      <CommutePlayer tracks={SAMPLE_TRACKS} initialDailyGoal={SAMPLE_GOAL} />,
    );

    // Đúng 1 thẻ <audio> với playsInline
    const audioMatches = html.match(/<audio\b/g) ?? [];
    expect(audioMatches).toHaveLength(1);
    expect(html).toContain('playsInline=""');
    expect(html).toContain('preload="auto"');

    // Thẻ mục tiêu hôm nay
    expect(html).toContain(commuteCopy.goal.title);
    expect(html).toContain("8 / 15 phút");
    expect(html).toContain("Trong đó 3 phút nghe khi di chuyển");
    expect(html).toContain('role="progressbar"');

    // Công tắc lặp mỗi câu 2 lần & các mốc khoảng lặng + tốc độ
    expect(html).toContain('role="switch"');
    expect(html).toContain(commuteCopy.options.repeatTwiceLabel);
    expect(html).toContain("Tắt");
    expect(html).toContain("1,5s");
    expect(html).toContain("3s");
    expect(html).toContain("5s");
    expect(html).toContain("0.75×");
    expect(html).toContain("0.9×");
    expect(html).toContain("1×");
    expect(html).toContain("1.15×");

    // Danh sách phát hiển thị cả bài học và câu shadowing cần luyện
    expect(html).toContain("Báo trễ tiến độ trong họp standup");
    expect(html).toContain("64 điểm");
  });

  it("parses saved commute preferences safely and falls back to defaults on bad input", () => {
    expect(parseCommutePrefs(null)).toEqual(DEFAULT_COMMUTE_PREFS);
    expect(parseCommutePrefs("{bad-json")).toEqual(DEFAULT_COMMUTE_PREFS);
    expect(
      parseCommutePrefs(JSON.stringify({ repeatTwice: true, gapMs: 3000, speed: 0.9 })),
    ).toEqual({
      repeatTwice: true,
      gapMs: 3000,
      speed: 0.9,
    });
    expect(
      parseCommutePrefs(JSON.stringify({ repeatTwice: "yes", gapMs: 9999, speed: 2.5 })),
    ).toEqual(DEFAULT_COMMUTE_PREFS);
  });

  it("formats milliseconds into m:ss", () => {
    expect(formatCommuteTime(0)).toBe("0:00");
    expect(formatCommuteTime(-500)).toBe("0:00");
    expect(formatCommuteTime(12_000)).toBe("0:12");
    expect(formatCommuteTime(105_000)).toBe("1:45");
  });
});
