import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { adminCopy } from "../../../content/admin";
import type { PlayerSegment } from "../../player/controls";
import { movePassageBoundary, resolveShadowPassages } from "../../shadowing/passages";

vi.mock("../../../app/admin/lessons/[slug]/shadow-passages/actions", () => ({
  saveShadowPassages: vi.fn(),
}));

import { ShadowPassagesEditor } from "./shadow-passages-editor";

function makeSegment(id: string, startMs: number, endMs: number, text: string): PlayerSegment {
  return {
    id,
    speaker: "A",
    speakerLabel: "Lan",
    startMs,
    endMs,
    text,
    vi: `Dịch ${id}`,
    words: text.split(/\s+/).map((t, idx) => ({
      t,
      s: startMs + idx * 500,
      e: startMs + (idx + 1) * 500,
      stress: false,
      weak: false,
      linkNext: false,
    })),
  };
}

describe("ShadowPassagesEditor", () => {
  const segments = [
    makeSegment("s1", 0, 10_000, "First sentence."),
    makeSegment("s2", 10_000, 20_000, "Second sentence."),
    makeSegment("s3", 20_000, 30_000, "Third sentence."),
    makeSegment("s4", 30_000, 40_000, "Fourth sentence."),
  ];

  it("renders passages, boundary controls, and sentences", () => {
    const html = renderToStaticMarkup(
      <ShadowPassagesEditor
        slug="daily-standup"
        source="db"
        base="2"
        segments={segments}
        savedPassages={[["s1", "s2"], ["s3", "s4"]]}
        canSave={true}
        disabledReason={null}
      />,
    );

    expect(html).toContain(adminCopy.shadowPassages.passageTitle(1, 2));
    expect(html).toContain(adminCopy.shadowPassages.passageTitle(2, 2));
    expect(html).toContain("First sentence.");
    expect(html).toContain("Fourth sentence.");
    expect(html).toContain(adminCopy.shadowPassages.pushDown);
    expect(html).toContain(adminCopy.shadowPassages.pullUp);
    expect(html).toContain(adminCopy.shadowPassages.save);
    expect(html).not.toContain(adminCopy.shadowPassages.warningShort);
    expect(html).not.toContain(adminCopy.shadowPassages.warningLong);
  });

  it("renders short (< 15s) and long (> 30s) warnings when passages are out of range", () => {
    const html = renderToStaticMarkup(
      <ShadowPassagesEditor
        slug="daily-standup"
        source="db"
        base="2"
        segments={[
          makeSegment("s1", 0, 8_000, "Short one."),
          makeSegment("s2", 8_000, 42_000, "Very long passage sentence."),
        ]}
        savedPassages={[["s1"], ["s2"]]}
        canSave={true}
        disabledReason={null}
      />,
    );

    expect(html).toContain(adminCopy.shadowPassages.warningShort);
    expect(html).toContain(adminCopy.shadowPassages.warningLong);
  });

  it("renders disabledReason notice when local pipeline saving is turned off", () => {
    const html = renderToStaticMarkup(
      <ShadowPassagesEditor
        slug="daily-standup"
        source="local"
        base="2026-12-20T00:00:00Z"
        segments={segments}
        savedPassages={null}
        canSave={false}
        disabledReason={adminCopy.shadowPassages.errors.localOff}
      />,
    );

    expect(html).toContain(adminCopy.shadowPassages.errors.localOff);
  });

  it("recalculates passage durations and warnings after boundary shift", () => {
    const initial = resolveShadowPassages(segments, [["s1", "s2"], ["s3", "s4"]]);
    const shifted = movePassageBoundary(initial, 0, "push_down");
    expect(shifted.map((p) => p.segmentIds)).toEqual([["s1"], ["s2", "s3", "s4"]]);
    expect(shifted[0].durationMs).toBe(10_000);
    expect(shifted[1].durationMs).toBe(30_000);

    const html = renderToStaticMarkup(
      <ShadowPassagesEditor
        slug="daily-standup"
        source="db"
        base="2"
        segments={segments}
        savedPassages={shifted.map((p) => p.segmentIds)}
        canSave={true}
        disabledReason={null}
      />,
    );

    expect(html).toContain(adminCopy.shadowPassages.warningShort);
    expect(html).not.toContain(adminCopy.shadowPassages.warningLong);
  });
});
