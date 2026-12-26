import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { LibraryLesson } from "../data";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import { LessonCard } from "./lesson-card";

function baseLesson(overrides: Partial<LibraryLesson> = {}): LibraryLesson {
  return {
    id: "l1",
    slug: "daily-standup",
    title: "Daily Standup",
    situation: "Team sync in the morning.",
    topic: "meetings",
    cefr: "B1",
    accent: "en-US",
    durationMs: 75_000,
    wpm: 145,
    source: "original-tts",
    state: { kind: "new" },
    ...overrides,
  };
}

describe("LessonCard", () => {
  it("shows 'Giọng thật' badge when source is original-recorded", () => {
    const html = renderToStaticMarkup(
      <ul>
        <LessonCard lesson={baseLesson({ source: "original-recorded" })} />
      </ul>,
    );
    expect(html).toContain("Giọng thật");
  });

  it("does not show 'Giọng thật' badge for TTS lessons", () => {
    const html = renderToStaticMarkup(
      <ul>
        <LessonCard lesson={baseLesson({ source: "original-tts" })} />
      </ul>,
    );
    expect(html).not.toContain("Giọng thật");
  });
});
