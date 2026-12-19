import { system } from "../db/pool";

export const THRESHOLD_LEVEL_KEYS = ["default", "A2", "B1", "B2"] as const;

export type ThresholdLevelKey = (typeof THRESHOLD_LEVEL_KEYS)[number];
export type CefrLevel = "A2" | "B1" | "B2";

export interface LevelThreshold {
  good: number;
  warn: number;
}

export type SpeechColorThresholds = Record<ThresholdLevelKey, LevelThreshold>;

export const DEFAULT_SPEECH_COLOR_THRESHOLDS: SpeechColorThresholds = {
  default: { good: 80, warn: 60 },
  A2: { good: 70, warn: 50 },
  B1: { good: 80, warn: 60 },
  B2: { good: 80, warn: 60 },
};

const LEVEL_LABELS: Record<ThresholdLevelKey, string> = {
  default: "Mặc định",
  A2: "Trình độ A2",
  B1: "Trình độ B1",
  B2: "Trình độ B2",
};

export function isCefrLevel(value: unknown): value is CefrLevel {
  return value === "A2" || value === "B1" || value === "B2";
}

function isValidLevelThreshold(good: unknown, warn: unknown): boolean {
  if (typeof good !== "number" || typeof warn !== "number") return false;
  if (!Number.isInteger(good) || !Number.isInteger(warn)) return false;
  return warn >= 1 && good <= 100 && warn < good;
}

export function normalizeSpeechColorThresholds(raw: unknown): SpeechColorThresholds {
  const result: SpeechColorThresholds = {
    default: { ...DEFAULT_SPEECH_COLOR_THRESHOLDS.default },
    A2: { ...DEFAULT_SPEECH_COLOR_THRESHOLDS.A2 },
    B1: { ...DEFAULT_SPEECH_COLOR_THRESHOLDS.B1 },
    B2: { ...DEFAULT_SPEECH_COLOR_THRESHOLDS.B2 },
  };

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return result;
  }

  const record = raw as Record<string, unknown>;
  for (const key of THRESHOLD_LEVEL_KEYS) {
    const entry = record[key];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const { good, warn } = entry as Record<string, unknown>;
    if (isValidLevelThreshold(good, warn)) {
      result[key] = { good: good as number, warn: warn as number };
    }
  }

  return result;
}

function parseStrictInteger(raw: string | undefined): number | null {
  const trimmed = raw?.trim() ?? "";
  if (!/^-?\d+$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function parseSpeechColorThresholdsInput(
  input: Record<string, string>,
): { ok: true; value: SpeechColorThresholds } | { ok: false; message: string } {
  const value: SpeechColorThresholds = {
    default: { ...DEFAULT_SPEECH_COLOR_THRESHOLDS.default },
    A2: { ...DEFAULT_SPEECH_COLOR_THRESHOLDS.A2 },
    B1: { ...DEFAULT_SPEECH_COLOR_THRESHOLDS.B1 },
    B2: { ...DEFAULT_SPEECH_COLOR_THRESHOLDS.B2 },
  };

  for (const key of THRESHOLD_LEVEL_KEYS) {
    const label = LEVEL_LABELS[key];
    const good = parseStrictInteger(input[`threshold_${key}_good`]);
    const warn = parseStrictInteger(input[`threshold_${key}_warn`]);

    if (good === null || warn === null) {
      return {
        ok: false,
        message: `${label}: ngưỡng Tốt và Cần chỉnh phải là số nguyên từ 1 đến 100.`,
      };
    }

    if (warn < 1 || warn > 100 || good < 1 || good > 100) {
      return {
        ok: false,
        message: `${label}: ngưỡng điểm phải nằm trong khoảng 1 đến 100.`,
      };
    }

    if (warn >= good) {
      return {
        ok: false,
        message: `${label}: ngưỡng Cần chỉnh (${warn}) phải nhỏ hơn ngưỡng Tốt (${good}).`,
      };
    }

    value[key] = { good, warn };
  }

  return { ok: true, value };
}

export function resolveThresholdsForLevel(
  thresholds: SpeechColorThresholds,
  level: CefrLevel | null | undefined,
): { levelKey: ThresholdLevelKey; threshold: LevelThreshold } {
  if (isCefrLevel(level)) {
    return {
      levelKey: level,
      threshold: thresholds[level] ?? DEFAULT_SPEECH_COLOR_THRESHOLDS[level],
    };
  }
  return {
    levelKey: "default",
    threshold: thresholds.default ?? DEFAULT_SPEECH_COLOR_THRESHOLDS.default,
  };
}

export async function getActiveSpeechThresholds(): Promise<SpeechColorThresholds> {
  try {
    const row = await system((db) =>
      db.one<{ speech_color_thresholds: unknown }>(
        `select speech_color_thresholds from public.ai_setting where id = 1`,
      ),
    );
    if (!row) return normalizeSpeechColorThresholds(null);
    return normalizeSpeechColorThresholds(row.speech_color_thresholds);
  } catch {
    return normalizeSpeechColorThresholds(null);
  }
}
