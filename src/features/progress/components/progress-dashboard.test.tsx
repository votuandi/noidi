import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { LearnerProgressData } from "../data";
import { computeProgressSummary } from "../metrics";
import { ProgressDashboard } from "./progress-dashboard";

function makeFullData(): LearnerProgressData {
  const summary = computeProgressSummary({
    timezone: "Asia/Ho_Chi_Minh",
    dailyGoalMinutes: 15,
    lessonsDoneTotal: 4,
    dailyActivities: [
      { date: "2026-12-26", minutes: 25, sentences_shadowed: 14, lessons_done: 1 },
      { date: "2026-12-25", minutes: 20, sentences_shadowed: 10, lessons_done: 1 },
    ],
    listeningResults: [
      {
        overall_score: 82,
        error_stats: { "final-sound": 4, "weak-form": 2 },
        created_at: "2026-12-25T08:00:00.000Z",
      },
    ],
    testAttempts: [],
    speechAttempts: [
      {
        overall: 74,
        created_at: "2026-12-03T08:00:00.000Z",
        words: [{ word: "thanks", score: 60, phonemes: [{ phoneme: "θ", score: 54 }] }],
      },
      {
        overall: 80,
        created_at: "2026-12-25T08:00:00.000Z",
        words: [{ word: "thanks", score: 72, phonemes: [{ phoneme: "θ", score: 62 }] }],
      },
    ],
    phonemeStats: [{ phoneme: "θ", attempts: 14, avg_score: 58 }],
    now: new Date("2026-12-26T05:00:00.000Z"),
  });

  return {
    summary,
    weakPhonemeDetails: [
      {
        ...summary.weakPhonemes[0],
        rules: [
          {
            ruleId: "rule-th",
            slug: "th-voiceless",
            titleVi: "Âm /θ/ đặt lưỡi giữa hai răng",
            explainVi: "Người Việt dễ đọc thành /t/.",
            tipVi: "Đặt nhẹ đầu lưỡi giữa hai răng và thổi hơi.",
            minimalPairs: [
              {
                wordA: "thank",
                ipaA: "/θæŋk/",
                wordB: "tank",
                ipaB: "/tæŋk/",
                audioUrlA: null,
                audioUrlB: null,
              },
            ],
            drills: [{ id: "d1", text: "Thank you for waiting.", audioUrl: null }],
            evidence: [],
            lowestScore: 58,
          },
        ],
        sentences: [
          {
            lessonSlug: "standup-delay-b1",
            lessonTitle: "Báo trễ trong stand-up",
            segmentId: "s1",
            text: "Thanks for waiting for the update.",
            vi: "Cảm ơn mọi người đã chờ cập nhật.",
            lastScore: 56,
          },
        ],
      },
    ],
    listeningErrorDetails: [
      {
        ...summary.topListeningErrors[0],
        suggestedLesson: {
          slug: "standup-delay-b1",
          title: "Báo trễ trong stand-up",
        },
      },
    ],
    speechThreshold: { good: 80, warn: 60 },
    speechLevelKey: "B1",
  };
}

describe("ProgressDashboard", () => {
  it("render đầy đủ tổng quan tuần, 3 âm yếu, 3 nhóm lỗi nghe và 4 biểu đồ SVG", () => {
    const html = renderToStaticMarkup(<ProgressDashboard data={makeFullData()} />);

    expect(html).toContain("Phút học tuần này");
    expect(html).toContain("45");
    expect(html).toContain("Chuỗi ngày");
    expect(html).toContain("3 âm yếu nhất");
    expect(html).toContain("/θ/");
    expect(html).toContain("+8đ");
    expect(html).toContain("3 nhóm lỗi nghe hay gặp nhất");
    expect(html).toContain("Âm cuối");
    expect(html).toContain("/lesson/standup-delay-b1/learn");
    expect(html).toContain("Phút học mỗi tuần");
    expect(html).toContain("Điểm nghe trung bình");
    expect(html).toContain("Điểm phát âm trung bình");
    expect(html).toContain("Tỷ lệ đúng theo nhóm lỗi nghe");
  });

  it("mở ngăn luyện âm tái sử dụng ErrorRuleTips và câu đã học khi có initialPhoneme", () => {
    const html = renderToStaticMarkup(
      <ProgressDashboard data={makeFullData()} initialPhoneme="θ" />,
    );

    expect(html).toContain("Luyện âm");
    expect(html).toContain("âm /θ/ đặt lưỡi giữa hai răng");
    expect(html).toContain("Đặt nhẹ đầu lưỡi giữa hai răng và thổi hơi.");
    expect(html).toContain("Các câu có âm này trong bài đã học");
    expect(html).toContain("Thanks for waiting for the update.");
    expect(html).toContain("/lesson/standup-delay-b1/learn");
  });

  it("render trạng thái rỗng thân thiện khi chưa có dữ liệu học", () => {
    const emptySummary = computeProgressSummary({
      timezone: "Asia/Ho_Chi_Minh",
      lessonsDoneTotal: 0,
      dailyActivities: [],
      listeningResults: [],
      testAttempts: [],
      speechAttempts: [],
      phonemeStats: [],
      now: new Date("2026-12-26T05:00:00.000Z"),
    });

    const html = renderToStaticMarkup(
      <ProgressDashboard
        data={{
          summary: emptySummary,
          weakPhonemeDetails: [],
          listeningErrorDetails: [],
          speechThreshold: { good: 80, warn: 60 },
          speechLevelKey: "default",
        }}
      />,
    );

    expect(html).toContain("Chưa có dữ liệu học");
    expect(html).toContain("Mở thư viện bài học");
    expect(html).toContain('href="/library"');
  });
});
