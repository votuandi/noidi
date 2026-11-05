export const EVENT_NAMES = [
  "lesson_started", "step_completed", "listen_pass_completed", "test_submitted",
  "sentence_recorded", "lesson_completed", "vocab_saved",
] as const;
export type EventName = (typeof EVENT_NAMES)[number];
export const LESSON_STEPS = ["vocab", "listen", "test", "shadowing"] as const;
export const TEST_TYPES = ["mcq", "gap", "dictation", "summary"] as const;
export const SHADOW_MODES = ["repeat", "shadow_text", "shadow_blind", "shadow_passage"] as const;
export const VOCAB_SOURCES = ["pre_listen", "tap"] as const;

function oneOf<const T extends readonly (string | number)[]>(values: T) {
  return (value: unknown): T[number] | null =>
    values.some((allowed) => allowed === value) ? value as T[number] : null;
}

function integer(min: number, max: number) {
  return (value: unknown): number | null =>
    typeof value === "number" && Number.isInteger(value) && value >= min && value <= max
      ? value : null;
}

const lesson = {
  lesson_slug: (value: unknown): string | null =>
    typeof value === "string" && value.length <= 80 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value)
      ? value : null,
  lesson_version: integer(1, 10_000),
};
const activeMs = integer(0, 14_400_000);
const score = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100
    ? Math.round(value * 10) / 10 : null;

export const EVENT_SCHEMA = {
  lesson_started: { ...lesson },
  step_completed: { ...lesson, step: oneOf(LESSON_STEPS), active_ms: activeMs },
  listen_pass_completed: { ...lesson, pass: oneOf([1, 2, 3] as const) },
  test_submitted: { ...lesson, type: oneOf(TEST_TYPES), score },
  sentence_recorded: { ...lesson, mode: oneOf(SHADOW_MODES), score },
  lesson_completed: { ...lesson, active_ms: activeMs },
  vocab_saved: { ...lesson, source: oneOf(VOCAB_SOURCES) },
} as const;

type Validated<F> = F extends (value: unknown) => infer V ? Exclude<V, null> : never;
export type EventPropsMap = {
  [N in EventName]: {
    -readonly [K in keyof (typeof EVENT_SCHEMA)[N]]:
      Validated<(typeof EVENT_SCHEMA)[N][K]>;
  };
};
export type EventProps<N extends EventName> = EventPropsMap[N];

export function sanitizeEventProps<N extends EventName>(name: N, props: unknown): EventProps<N> | null {
  if (!Object.hasOwn(EVENT_SCHEMA, name) || !props || typeof props !== "object" || Array.isArray(props)) {
    return null;
  }
  const input = props as Record<string, unknown>;
  const clean: Record<string, unknown> = {};
  for (const [key, validate] of Object.entries(EVENT_SCHEMA[name])) {
    if (!Object.hasOwn(input, key)) return null;
    const value = validate(input[key]);
    if (value === null) return null;
    clean[key] = value;
  }
  return clean as EventProps<N>;
}
