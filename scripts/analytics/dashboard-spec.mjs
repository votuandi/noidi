import { LESSON_STEPS } from "../../src/lib/analytics/catalog.ts";

export const DASHBOARD_NAME = "NóiĐi · Học tập";

export function buildInsights() {
  return [
    {
      name: "Phút học theo ngày",
      description: "Tổng thời gian học chủ động ở các bước, quy đổi từ mili giây sang phút.",
      query: {
        kind: "InsightVizNode",
        source: {
          kind: "TrendsQuery",
          series: [{ kind: "EventsNode", event: "step_completed", math: "sum", math_property: "active_ms" }],
          interval: "day",
          trendsFilter: { formula: "A / 60000", display: "ActionsBar" },
          dateRange: { date_from: "-30d" },
        },
      },
    },
    {
      name: "Phễu các bước trong bài",
      description: "Tỷ lệ đi từ bắt đầu bài qua bốn bước đến hoàn thành, trong cửa sổ 7 ngày.",
      query: {
        kind: "InsightVizNode",
        source: {
          kind: "FunnelsQuery",
          series: [
            { kind: "EventsNode", event: "lesson_started" },
            ...LESSON_STEPS.map((step) => ({
              kind: "EventsNode", event: "step_completed",
              properties: [{ key: "step", value: [step], operator: "exact", type: "event" }],
            })),
            { kind: "EventsNode", event: "lesson_completed" },
          ],
          funnelsFilter: { funnelOrderType: "ordered", funnelWindowInterval: 7, funnelWindowIntervalUnit: "day" },
          dateRange: { date_from: "-30d" },
        },
      },
    },
    {
      name: "Điểm trung bình theo tuần",
      description: "Điểm trung bình bài kiểm tra và câu ghi âm trên thang 0–100.",
      query: {
        kind: "InsightVizNode",
        source: {
          kind: "TrendsQuery",
          series: ["test_submitted", "sentence_recorded"].map((event) => ({
            kind: "EventsNode", event, math: "avg", math_property: "score",
          })),
          interval: "week",
          dateRange: { date_from: "-90d" },
        },
      },
    },
  ];
}
