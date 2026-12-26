import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { privacyCopy } from "../../../content/privacy";
import { shadowingCopy } from "../../../content/shadowing";
import type { PlayerLesson } from "../../player/controls";
import type { MicCheckResult } from "../mic-check";

const { useMicCheckMock } = vi.hoisted(() => ({
  useMicCheckMock: vi.fn(),
}));

vi.mock("../use-mic-check", () => ({
  useMicCheck: useMicCheckMock,
}));

vi.mock("./mic-check-panel", () => ({
  MicCheckPanel: () => null,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: React.ReactNode;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

import { ShadowingStep } from "./shadowing-step";

const LESSON: PlayerLesson = {
  slug: "daily-standup",
  title: "Daily Standup",
  audioUrl: "/media/lessons/daily-standup/audio.m4a",
  durationMs: 30_000,
  annotated: true,
  segments: [
    {
      id: "s1",
      speaker: "A",
      speakerLabel: "Lan",
      startMs: 0,
      endMs: 15_000,
      text: "Good morning everyone.",
      vi: "Chào buổi sáng mọi người.",
      words: [
        { t: "Good", s: 0, e: 400, stress: false, weak: false, linkNext: false },
        { t: "morning", s: 400, e: 800, stress: false, weak: false, linkNext: false },
        { t: "everyone.", s: 800, e: 1200, stress: false, weak: false, linkNext: false },
      ],
    },
  ],
};

function setMicState(phase: "idle" | "done", result: MicCheckResult | null = null) {
  useMicCheckMock.mockReturnValue({
    phase,
    result,
    level: 0,
    start: vi.fn(),
  });
}

describe("ShadowingStep mode unlocking", () => {
  beforeEach(() => {
    setMicState("idle", null);
  });

  it("locks shadowBlind with /settings link when learner has not passed shadowText and shadowBlindRequirePass=true", () => {
    const html = renderToStaticMarkup(
      <ShadowingStep
        lesson={LESSON}
        version={1}
        mode="learner"
        initialHasPassedShadowText={false}
        shadowBlindRequirePass={true}
      />,
    );

    expect(html).toContain(shadowingCopy.shadowBlind.lockedNeedPass);
    expect(html).toContain(shadowingCopy.shadowBlind.unlockSettingsLink);
    expect(html).toContain('href="/settings"');
    // repeat, shadowText, shadowFull have "Bắt đầu luyện" (3 buttons); shadowBlind is locked
    const startButtonMatches = html.match(new RegExp(shadowingCopy.shadowText.start, "g")) ?? [];
    expect(startButtonMatches).toHaveLength(3);
  });

  it("unlocks shadowBlind when shadowBlindRequirePass=false", () => {
    const html = renderToStaticMarkup(
      <ShadowingStep
        lesson={LESSON}
        version={1}
        mode="learner"
        initialHasPassedShadowText={false}
        shadowBlindRequirePass={false}
      />,
    );

    expect(html).not.toContain(shadowingCopy.shadowBlind.lockedNeedPass);
    const startButtonMatches = html.match(new RegExp(shadowingCopy.shadowText.start, "g")) ?? [];
    expect(startButtonMatches).toHaveLength(4);
  });

  it("unlocks shadowBlind when initialHasPassedShadowText=true and shows shadowFull history hint", () => {
    const html = renderToStaticMarkup(
      <ShadowingStep
        lesson={LESSON}
        version={1}
        mode="learner"
        initialHasPassedShadowText={true}
        shadowBlindRequirePass={true}
        initialShadowFullHistory={{
          firstScore: 71,
          bestScore: 86,
          latestScore: 86,
          attemptCount: 2,
        }}
      />,
    );

    expect(html).not.toContain(shadowingCopy.shadowBlind.lockedNeedPass);
    expect(html).toContain(shadowingCopy.shadowFull.historyHint(71, 86, 2));
    const startButtonMatches = html.match(new RegExp(shadowingCopy.shadowText.start, "g")) ?? [];
    expect(startButtonMatches).toHaveLength(4);
  });

  it("locks shadowText, shadowBlind, and shadowFull simultaneously when using speakers", () => {
    setMicState("done", {
      label: "speaker",
      noiseDb: -52,
      voiceDb: -18,
      snrDb: 34,
      issues: ["speaker"],
    });

    const html = renderToStaticMarkup(
      <ShadowingStep
        lesson={LESSON}
        version={1}
        mode="learner"
        initialHasPassedShadowText={true}
        shadowBlindRequirePass={false}
      />,
    );

    const lockedBadges = html.match(new RegExp(shadowingCopy.locked, "g")) ?? [];
    expect(lockedBadges).toHaveLength(3);
    // Only repeat stays unlocked
    const startButtonMatches = html.match(new RegExp(shadowingCopy.shadowText.start, "g")) ?? [];
    expect(startButtonMatches).toHaveLength(1);
  });
});

describe("ShadowingStep hộp chọn lưu bản ghi", () => {
  beforeEach(() => setMicState("idle", null));

  it("hiện lần đầu với thời hạn hiện tại và link chính sách", () => {
    const html = renderToStaticMarkup(
      <ShadowingStep lesson={LESSON} version={1} needsRecordingConsent recordingRetentionDays={30} />,
    );
    expect(html).toContain(privacyCopy.consent.heading);
    expect(html).toContain("Không lưu — chỉ giữ điểm số");
    expect(html).toContain('href="/privacy"');
    expect(html.match(/<input[^>]*checked[^>]*>/g)).toEqual([expect.stringContaining('value="30"')]);
  });

  it("không hiện khi đã xác nhận hoặc khi admin xem trước", () => {
    for (const props of [{ needsRecordingConsent: false }, { needsRecordingConsent: true, mode: "preview" as const }]) {
      const html = renderToStaticMarkup(<ShadowingStep lesson={LESSON} version={1} {...props} />);
      expect(html).not.toContain(privacyCopy.consent.heading);
    }
  });
});
