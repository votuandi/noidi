import { beforeEach, describe, expect, it, vi } from "vitest";

const { systemMock } = vi.hoisted(() => ({
  systemMock: vi.fn(),
}));

vi.mock("../db/pool", () => ({
  system: systemMock,
}));

import {
  DEFAULT_SPEECH_COLOR_THRESHOLDS,
  getActiveSpeechThresholds,
  isCefrLevel,
  normalizeSpeechColorThresholds,
  parseSpeechColorThresholdsInput,
  resolveThresholdsForLevel,
} from "./thresholds";

describe("thresholds", () => {
  beforeEach(() => {
    systemMock.mockReset();
  });

  it("có ngưỡng mặc định 80/60 và A2 là 70/50", () => {
    expect(DEFAULT_SPEECH_COLOR_THRESHOLDS.default).toEqual({ good: 80, warn: 60 });
    expect(DEFAULT_SPEECH_COLOR_THRESHOLDS.A2).toEqual({ good: 70, warn: 50 });
    expect(DEFAULT_SPEECH_COLOR_THRESHOLDS.B1).toEqual({ good: 80, warn: 60 });
    expect(DEFAULT_SPEECH_COLOR_THRESHOLDS.B2).toEqual({ good: 80, warn: 60 });
  });

  it("isCefrLevel nhận diện đúng A2/B1/B2", () => {
    expect(isCefrLevel("A2")).toBe(true);
    expect(isCefrLevel("B1")).toBe(true);
    expect(isCefrLevel("B2")).toBe(true);
    expect(isCefrLevel("C1")).toBe(false);
    expect(isCefrLevel("default")).toBe(false);
    expect(isCefrLevel(null)).toBe(false);
    expect(isCefrLevel(undefined)).toBe(false);
  });

  it("normalizeSpeechColorThresholds fallback khóa thiếu hoặc sai", () => {
    expect(normalizeSpeechColorThresholds(null)).toEqual(DEFAULT_SPEECH_COLOR_THRESHOLDS);
    expect(
      normalizeSpeechColorThresholds({
        default: { good: 85, warn: 65 },
        A2: { good: 50, warn: 50 }, // sai: warn >= good
        B1: { good: 101, warn: 60 }, // sai: > 100
        B2: { good: 88.5, warn: 60 }, // sai: không nguyên
      }),
    ).toEqual({
      default: { good: 85, warn: 65 },
      A2: { good: 70, warn: 50 },
      B1: { good: 80, warn: 60 },
      B2: { good: 80, warn: 60 },
    });
  });

  it("parseSpeechColorThresholdsInput chấp nhận input hợp lệ", () => {
    const parsed = parseSpeechColorThresholdsInput({
      threshold_default_good: "82",
      threshold_default_warn: "62",
      threshold_A2_good: "60",
      threshold_A2_warn: "40",
      threshold_B1_good: "78",
      threshold_B1_warn: "58",
      threshold_B2_good: "85",
      threshold_B2_warn: "65",
    });

    expect(parsed).toEqual({
      ok: true,
      value: {
        default: { good: 82, warn: 62 },
        A2: { good: 60, warn: 40 },
        B1: { good: 78, warn: 58 },
        B2: { good: 85, warn: 65 },
      },
    });
  });

  it("parseSpeechColorThresholdsInput từ chối warn >= good, ngoài 1..100 hoặc không phải số nguyên", () => {
    const base = {
      threshold_default_good: "80",
      threshold_default_warn: "60",
      threshold_A2_good: "70",
      threshold_A2_warn: "50",
      threshold_B1_good: "80",
      threshold_B1_warn: "60",
      threshold_B2_good: "80",
      threshold_B2_warn: "60",
    };

    expect(
      parseSpeechColorThresholdsInput({ ...base, threshold_A2_good: "50", threshold_A2_warn: "50" }).ok,
    ).toBe(false);
    expect(
      parseSpeechColorThresholdsInput({ ...base, threshold_A2_good: "45", threshold_A2_warn: "50" }).ok,
    ).toBe(false);
    expect(
      parseSpeechColorThresholdsInput({ ...base, threshold_B2_good: "101" }).ok,
    ).toBe(false);
    expect(
      parseSpeechColorThresholdsInput({ ...base, threshold_default_warn: "0" }).ok,
    ).toBe(false);
    expect(
      parseSpeechColorThresholdsInput({ ...base, threshold_B1_good: "75.5" }).ok,
    ).toBe(false);
    expect(
      parseSpeechColorThresholdsInput({ ...base, threshold_B1_good: "abc" }).ok,
    ).toBe(false);
  });

  it("resolveThresholdsForLevel chọn đúng theo trình độ hoặc fallback default", () => {
    const custom = {
      default: { good: 80, warn: 60 },
      A2: { good: 60, warn: 40 },
      B1: { good: 78, warn: 58 },
      B2: { good: 85, warn: 65 },
    };

    expect(resolveThresholdsForLevel(custom, "A2")).toEqual({
      levelKey: "A2",
      threshold: { good: 60, warn: 40 },
    });
    expect(resolveThresholdsForLevel(custom, "B2")).toEqual({
      levelKey: "B2",
      threshold: { good: 85, warn: 65 },
    });
    expect(resolveThresholdsForLevel(custom, null)).toEqual({
      levelKey: "default",
      threshold: { good: 80, warn: 60 },
    });
    expect(resolveThresholdsForLevel(custom, undefined)).toEqual({
      levelKey: "default",
      threshold: { good: 80, warn: 60 },
    });
  });

  it("getActiveSpeechThresholds đọc DB và fallback mặc định khi lỗi hoặc chưa có dòng", async () => {
    systemMock.mockImplementationOnce(async (fn: (db: unknown) => Promise<unknown>) =>
      fn({
        one: vi.fn().mockResolvedValue({
          speech_color_thresholds: {
            default: { good: 82, warn: 62 },
            A2: { good: 65, warn: 45 },
            B1: { good: 80, warn: 60 },
            B2: { good: 85, warn: 65 },
          },
        }),
      }),
    );

    const active = await getActiveSpeechThresholds();
    expect(active.A2).toEqual({ good: 65, warn: 45 });

    systemMock.mockRejectedValueOnce(new Error("db offline"));
    const fallback = await getActiveSpeechThresholds();
    expect(fallback).toEqual(DEFAULT_SPEECH_COLOR_THRESHOLDS);
  });
});
