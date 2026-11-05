import type { EventName, EventProps } from "@/lib/analytics/catalog";

export const SAMPLE_LESSON = { lesson_slug: "dev-sample", lesson_version: 1 } as const;

export type SampleEvent = {
  [N in EventName]: { name: N; props: EventProps<N> };
}[EventName];

const samples = {
  lesson_started: { name: "lesson_started", props: { ...SAMPLE_LESSON } },
  step_completed: { name: "step_completed", props: { ...SAMPLE_LESSON, step: "vocab", active_ms: 120000 } },
  listen_pass_completed: { name: "listen_pass_completed", props: { ...SAMPLE_LESSON, pass: 1 } },
  test_submitted: { name: "test_submitted", props: { ...SAMPLE_LESSON, type: "mcq", score: 80 } },
  sentence_recorded: { name: "sentence_recorded", props: { ...SAMPLE_LESSON, mode: "repeat", score: 72 } },
  lesson_completed: { name: "lesson_completed", props: { ...SAMPLE_LESSON, active_ms: 1260000 } },
  vocab_saved: { name: "vocab_saved", props: { ...SAMPLE_LESSON, source: "pre_listen" } },
} satisfies { [N in EventName]: { name: N; props: EventProps<N> } };

export function sampleEvent(name: EventName): SampleEvent {
  return samples[name];
}

export const ABANDONED_SESSION = [
  samples.lesson_started,
  samples.vocab_saved,
  samples.step_completed,
  samples.listen_pass_completed,
  { name: "listen_pass_completed", props: { ...SAMPLE_LESSON, pass: 2 } },
  { name: "listen_pass_completed", props: { ...SAMPLE_LESSON, pass: 3 } },
  { name: "step_completed", props: { ...SAMPLE_LESSON, step: "listen", active_ms: 480000 } },
] satisfies SampleEvent[];

export const FULL_SESSION = [
  ...ABANDONED_SESSION,
  samples.test_submitted,
  { name: "test_submitted", props: { ...SAMPLE_LESSON, type: "dictation", score: 65 } },
  { name: "step_completed", props: { ...SAMPLE_LESSON, step: "test", active_ms: 300000 } },
  samples.sentence_recorded,
  { name: "sentence_recorded", props: { ...SAMPLE_LESSON, mode: "shadow_text", score: 68 } },
  { name: "step_completed", props: { ...SAMPLE_LESSON, step: "shadowing", active_ms: 360000 } },
  samples.lesson_completed,
] satisfies SampleEvent[];
