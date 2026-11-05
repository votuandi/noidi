import { describe, expect, expectTypeOf, it } from "vitest";
import { EVENT_NAMES, EVENT_SCHEMA, sanitizeEventProps, type EventName, type EventProps } from "./catalog";

const lesson = { lesson_slug: "dev-sample", lesson_version: 1 };
const valid = {
  lesson_started: lesson,
  step_completed: { ...lesson, step: "listen", active_ms: 0 },
  listen_pass_completed: { ...lesson, pass: 3 },
  test_submitted: { ...lesson, type: "mcq", score: 80 },
  sentence_recorded: { ...lesson, mode: "repeat", score: 72.3 },
  lesson_completed: { ...lesson, active_ms: 14_400_000 },
  vocab_saved: { ...lesson, source: "tap" },
} satisfies { [N in EventName]: EventProps<N> };

describe("event catalog", () => {
  it("keeps schema and catalog in sync with strict inferred types", () => {
    expect(Object.keys(EVENT_SCHEMA)).toEqual([...EVENT_NAMES]);
    expectTypeOf<EventProps<"step_completed">["step"]>().toEqualTypeOf<"vocab" | "listen" | "test" | "shadowing">();
    expectTypeOf<EventProps<"test_submitted">["score"]>().toEqualTypeOf<number>();
  });

  it.each(EVENT_NAMES)("accepts %s and strips arbitrary learner data", (name) => {
    expect(sanitizeEventProps(name, {
      ...valid[name], summary_text: "private", answer: "private", audio: "private", transcript: "private",
    } as never)).toEqual(valid[name]);
    for (const key of Object.keys(valid[name])) {
      const missing: Record<string, unknown> = { ...valid[name] };
      delete missing[key];
      expect(sanitizeEventProps(name, missing)).toBeNull();
    }
  });

  it("rejects unknown names and non-object inputs", () => {
    for (const name of ["unknown", "toString", "__proto__"]) {
      expect(sanitizeEventProps(name as EventName, lesson)).toBeNull();
    }
    for (const props of [null, undefined, [], "text", 42]) {
      expect(sanitizeEventProps("lesson_started", props)).toBeNull();
    }
  });

  it("validates lesson boundaries", () => {
    for (const slug of ["", "A", "a_b", "-a", "a-", "a".repeat(81), "a b"]) {
      expect(sanitizeEventProps("lesson_started", { ...lesson, lesson_slug: slug })).toBeNull();
    }
    for (const version of [0, 10001, 1.5, NaN, "1"]) {
      expect(sanitizeEventProps("lesson_started", { ...lesson, lesson_version: version })).toBeNull();
    }
    expect(sanitizeEventProps("lesson_started", { lesson_slug: "a".repeat(80), lesson_version: 10000 })).not.toBeNull();
  });

  it("rejects invalid enums, durations and scores", () => {
    for (const [name, key, values] of [
      ["step_completed", "step", ["free text", "Listen"]],
      ["listen_pass_completed", "pass", [0, 4, "1"]],
      ["test_submitted", "type", ["free text"]],
      ["sentence_recorded", "mode", ["free text"]],
      ["vocab_saved", "source", ["free text"]],
      ["step_completed", "active_ms", [-1, 0.5, 14400001, Infinity]],
      ["test_submitted", "score", [-1, 101, NaN, Infinity, "80"]],
    ] as const) {
      for (const value of values) {
        expect(sanitizeEventProps(name, { ...valid[name], [key]: value })).toBeNull();
      }
    }
    expect(sanitizeEventProps("sentence_recorded", { ...valid.sentence_recorded, score: 72.345 })?.score).toBe(72.3);
  });
});
