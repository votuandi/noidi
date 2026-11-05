import { describe, expect, it } from "vitest";
import { buildInsights, DASHBOARD_NAME } from "../../../scripts/analytics/dashboard-spec.mjs";
import { EVENT_NAMES, LESSON_STEPS } from "./catalog";

describe("PostHog learning dashboard", () => {
  it("defines exactly three insights using known events", () => {
    expect(DASHBOARD_NAME).toBe("NóiĐi · Học tập");
    const insights = buildInsights();
    expect(insights.map((insight) => insight.name)).toEqual([
      "Phút học theo ngày", "Phễu các bước trong bài", "Điểm trung bình theo tuần",
    ]);
    for (const insight of insights) {
      expect(insight.description).not.toBe("");
      expect(insight.query.kind).toBe("InsightVizNode");
      for (const series of insight.query.source.series) {
        expect(series.kind).toBe("EventsNode");
        expect(EVENT_NAMES).toContain(series.event);
      }
    }
  });

  it("converts active milliseconds to daily minutes", () => {
    expect(buildInsights()[0].query.source).toEqual({
      kind: "TrendsQuery",
      series: [{ kind: "EventsNode", event: "step_completed", math: "sum", math_property: "active_ms" }],
      interval: "day",
      trendsFilter: { formula: "A / 60000", display: "ActionsBar" },
      dateRange: { date_from: "-30d" },
    });
  });

  it("orders the funnel through all lesson steps in a seven day window", () => {
    const source = buildInsights()[1].query.source;
    expect(source.kind).toBe("FunnelsQuery");
    expect(source.series).toEqual([
      { kind: "EventsNode", event: "lesson_started" },
      ...LESSON_STEPS.map((step) => ({
        kind: "EventsNode", event: "step_completed",
        properties: [{ key: "step", value: [step], operator: "exact", type: "event" }],
      })),
      { kind: "EventsNode", event: "lesson_completed" },
    ]);
    expect(source.funnelsFilter).toEqual({
      funnelOrderType: "ordered", funnelWindowInterval: 7, funnelWindowIntervalUnit: "day",
    });
    expect(source.dateRange).toEqual({ date_from: "-30d" });
  });

  it("averages both score events weekly over ninety days", () => {
    expect(buildInsights()[2].query.source).toEqual({
      kind: "TrendsQuery",
      series: [
        { kind: "EventsNode", event: "test_submitted", math: "avg", math_property: "score" },
        { kind: "EventsNode", event: "sentence_recorded", math: "avg", math_property: "score" },
      ],
      interval: "week", dateRange: { date_from: "-90d" },
    });
  });
});
