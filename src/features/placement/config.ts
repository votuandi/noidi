export const PLACEMENT_BANDS = ["A2", "A2+", "B1", "B1+", "B2", "B2+"] as const;
export type PlacementBand = (typeof PLACEMENT_BANDS)[number];

export const CEFR_LEVELS = ["A2", "B1", "B2"] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

export const DEFAULT_LEVEL: CefrLevel = "B1";

export const LEARNING_GOALS = [
  "meetings_work",
  "presentations",
  "daily_conversation",
  "news",
] as const;
export type LearningGoal = (typeof LEARNING_GOALS)[number];

export const FIT_FEEDBACK_OPTIONS = ["too_easy", "just_right", "too_hard"] as const;
export type FitFeedback = (typeof FIT_FEEDBACK_OPTIONS)[number];

export type SpeakingPrompt = {
  index: 0 | 1 | 2;
  level: CefrLevel;
  text: string;
  hintVi: string;
};

export const SPEAKING_PROMPTS: readonly SpeakingPrompt[] = [
  {
    index: 0,
    level: "A2",
    text: "Could you send me the meeting notes after lunch?",
    hintVi: "Câu ngắn quen thuộc trong công việc hằng ngày.",
  },
  {
    index: 1,
    level: "B1",
    text: "We should review the project timeline before we share it with the client.",
    hintVi: "Câu trung cấp có nối âm và cụm từ công sở.",
  },
  {
    index: 2,
    level: "B2",
    text: "Although the schedule is tight, our team can still deliver a reliable update by Friday.",
    hintVi: "Câu phức chú ý ngữ điệu và âm cuối.",
  },
];

export const GOAL_TOPIC_GROUPS: Record<LearningGoal, readonly string[]> = {
  meetings_work: ["meetings", "calls", "clients", "work"],
  presentations: ["presentations", "meetings"],
  daily_conversation: ["small-talk", "calls", "daily"],
  news: ["news"],
};

export function parsePlacementBand(value: unknown): PlacementBand | null {
  return typeof value === "string" && (PLACEMENT_BANDS as readonly string[]).includes(value)
    ? (value as PlacementBand)
    : null;
}

export function parseCefrLevel(value: unknown): CefrLevel | null {
  return typeof value === "string" && (CEFR_LEVELS as readonly string[]).includes(value)
    ? (value as CefrLevel)
    : null;
}

export function parseLearningGoal(value: unknown): LearningGoal | null {
  return typeof value === "string" && (LEARNING_GOALS as readonly string[]).includes(value)
    ? (value as LearningGoal)
    : null;
}

export function parseFitFeedback(value: unknown): FitFeedback | null {
  return typeof value === "string" && (FIT_FEEDBACK_OPTIONS as readonly string[]).includes(value)
    ? (value as FitFeedback)
    : null;
}

export function isValidSegmentId(value: unknown): value is string {
  return typeof value === "string" && /^s[1-9][0-9]*$/.test(value);
}

export function isValidUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}
