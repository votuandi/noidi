import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { TodayPageData } from "../data";
import { TodayDashboard } from "./today-dashboard";

function makeData(overrides: Partial<TodayPageData> = {}): TodayPageData {
  return {
    recommendation: {
      primary: {
        lesson: {
          id: "l1",
          slug: "standup-b1",
          title: "Daily Standup Update",
          situation: "Cập nhật tiến độ cuộc họp sáng.",
          topic: "meetings",
          cefr: "B1",
          accent: "en-US",
          durationMs: 120_000,
          wpm: 135,
          createdAt: "2026-12-20T00:00:00.000Z",
        },
        action: "continue",
        reason: "in_progress",
      },
      alternatives: [
        {
          lesson: {
            id: "l2",
            slug: "client-call-b1",
            title: "Client Status Call",
            situation: "Gọi điện báo tiến độ cho khách hàng.",
            topic: "clients",
            cefr: "B1",
            accent: "en-GB",
            durationMs: 90_000,
            wpm: 130,
            createdAt: "2026-12-21T00:00:00.000Z",
          },
          action: "start",
        },
      ],
      targetLevel: "B1",
      lastAccent: "en-US",
    },
    lowestSentences: [
      {
        lessonSlug: "standup-b1",
        lessonTitle: "Daily Standup Update",
        segmentId: "s1",
        text: "Could you send the notes after lunch?",
        vi: "Bạn gửi ghi chú sau bữa trưa nhé?",
        score: 48,
        createdAt: "2026-12-26T09:00:00.000Z",
      },
    ],
    dueVocabCount: 12,
    todayMinutes: 5,
    dailyGoalMinutes: 15,
    onboardingCompleted: true,
    ...overrides,
  };
}

describe("TodayDashboard", () => {
  it("render đầy đủ bài chính đang học dở, mục tiêu ngày, từ cần ôn, bài thay thế và 5 câu điểm thấp", () => {
    const html = renderToStaticMarkup(<TodayDashboard data={makeData()} />);

    expect(html).toContain('aria-label="Tổng quan hôm nay"');
    expect(html).toContain("Mục tiêu hôm nay");
    expect(html).toContain("5 / 15 phút");
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="5"');
    expect(html).toContain('aria-valuemax="15"');
    expect(html).toContain("12 từ đến hạn");
    expect(html).toContain("Ôn ngay");
    expect(html).toContain("Đang học dở");
    expect(html).toContain("Daily Standup Update");
    expect(html).toContain("Học tiếp");
    expect(html).toContain("/lesson/standup-b1/learn?from=today");
    expect(html).toContain("/lesson/standup-b1?from=today");
    expect(html).toContain("Hoặc chọn bài khác cùng trình độ");
    expect(html).toContain("/lesson/client-call-b1/learn?from=today");
    expect(html).toContain("Bắt đầu");
    expect(html).toContain("5 câu điểm thấp nhất tuần này");
    expect(html).toContain('lang="en"');
    expect(html).toContain("48đ");
    expect(html).toContain("/lesson/standup-b1/learn?step=shadowing&amp;from=today");
  });

  it("hiện trạng thái đạt mục tiêu, 0 từ đến hạn, lời mời onboarding và ẩn khối 5 câu khi rỗng", () => {
    const html = renderToStaticMarkup(
      <TodayDashboard
        data={makeData({
          todayMinutes: 20,
          dailyGoalMinutes: 15,
          dueVocabCount: 0,
          lowestSentences: [],
          onboardingCompleted: false,
        })}
      />,
    );

    expect(html).toContain("Đã đạt mục tiêu hôm nay!");
    expect(html).toContain("0 từ");
    expect(html).toContain("Bạn đã ôn hết từ hôm nay");
    expect(html).toContain("Mở sổ từ");
    expect(html).toContain("/onboarding");
    expect(html).not.toContain("5 câu điểm thấp nhất tuần này");
  });

  it("hiện đúng nhãn nút và badge cho bài thay thế đang học dở và đã hoàn thành", () => {
    const base = makeData();
    const html = renderToStaticMarkup(
      <TodayDashboard
        data={makeData({
          recommendation: {
            ...base.recommendation,
            primary: {
              ...base.recommendation.primary!,
              action: "start",
              reason: "matched",
            },
            alternatives: [
              {
                lesson: {
                  ...base.recommendation.alternatives[0].lesson,
                  id: "l-cont",
                  slug: "alt-continue-b1",
                  title: "Alt Continue",
                },
                action: "continue",
              },
              {
                lesson: {
                  ...base.recommendation.alternatives[0].lesson,
                  id: "l-rev",
                  slug: "alt-review-b1",
                  title: "Alt Review",
                },
                action: "review",
              },
            ],
          },
        })}
      />,
    );

    expect(html).toContain("Đang học dở");
    expect(html).toContain("Học tiếp");
    expect(html).toContain("Ôn lại");
  });

  it("hiện trạng thái rỗng khi kho chưa có bài xuất bản", () => {
    const html = renderToStaticMarkup(
      <TodayDashboard
        data={makeData({
          recommendation: {
            primary: null,
            alternatives: [],
            targetLevel: "B1",
            lastAccent: null,
          },
          lowestSentences: [],
        })}
      />,
    );

    expect(html).toContain("Chưa có bài gợi ý");
    expect(html).toContain("/library");
    expect(html).not.toContain("Hoặc chọn bài khác cùng trình độ");
  });
});
