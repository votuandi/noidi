import { describe, expect, it } from "vitest";
import {
  dictationSegmentsFrom,
  gradeDictation,
  normalizeDictationToken,
  parseDictationAttemptBody,
  publicDictationFrom,
  type DictationPublicItem,
  type DictationSegment,
} from "./dictation";

const sampleSegments: DictationSegment[] = [
  {
    id: "s1",
    speaker: "Minh",
    text: "I'm going to check the client's reports.",
    startMs: 1000,
    endMs: 4200,
    words: [
      { t: "I'm", s: 1020, e: 1220 },
      { t: "going", s: 1250, e: 1600 },
      { t: "to", s: 1620, e: 1750, weak: true },
      { t: "check", s: 1780, e: 2150 },
      { t: "the", s: 2180, e: 2300, weak: true },
      { t: "client's", s: 2350, e: 2950 },
      { t: "reports.", s: 3000, e: 4100 },
    ],
  },
  {
    id: "s2",
    speaker: "Linh",
    text: "We finished and stopped early, so we cannot wait.",
    startMs: 5000,
    endMs: 8800,
    words: [
      { t: "We", s: 5050, e: 5200 },
      { t: "finished", s: 5250, e: 5800 },
      { t: "and", s: 5850, e: 6000, weak: true },
      { t: "stopped", s: 6050, e: 6550 },
      { t: "early,", s: 6600, e: 7050 },
      { t: "so", s: 7100, e: 7250, weak: true },
      { t: "we", s: 7300, e: 7450 },
      { t: "cannot", s: 7500, e: 8050 },
      { t: "wait.", s: 8100, e: 8700 },
    ],
  },
  {
    id: "s3",
    speaker: "Minh",
    text: "Do not forget the schedule.",
    startMs: 9000,
    endMs: 11200,
    words: [
      { t: "Do", s: 9050, e: 9200 },
      { t: "not", s: 9220, e: 9450 },
      { t: "forget", s: 9500, e: 9950 },
      { t: "the", s: 10000, e: 10150, weak: true },
      { t: "schedule.", s: 10200, e: 11100 },
    ],
  },
];

const items: DictationPublicItem[] = [
  { id: "d1", segmentId: "s1" },
  { id: "d2", segmentId: "s2" },
  { id: "d3", segmentId: "s3" },
];

describe("normalizeDictationToken", () => {
  it("lowercases, converts curly apostrophes, and strips edge punctuation", () => {
    expect(normalizeDictationToken("“I’m”")).toBe("i'm");
    expect(normalizeDictationToken("reports.,!?")).toBe("reports");
    expect(normalizeDictationToken("client’s")).toBe("client's");
    expect(normalizeDictationToken("...")).toBe("");
  });
});

describe("publicDictationFrom & dictationSegmentsFrom", () => {
  it("extracts valid dictation items and ignores invalid ones", () => {
    const payload = {
      tests: {
        dictation: [
          { id: "d1", segmentId: "s1" },
          { id: "d0", segmentId: "s1" },
          { id: "q1", segmentId: "s1" },
          { id: "d2", segmentId: "" },
          { id: "d3", segmentId: "s3" },
        ],
      },
    };
    expect(publicDictationFrom(payload)).toEqual([
      { id: "d1", segmentId: "s1" },
      { id: "d3", segmentId: "s3" },
    ]);
  });

  it("extracts dictation segments from lesson payload", () => {
    const payload = {
      speakers: [{ id: "A", name: "Minh" }],
      segments: [
        {
          id: "s1",
          speaker: "A",
          startMs: 100,
          endMs: 900,
          text: "Hello world.",
          words: [
            { t: "Hello", s: 120, e: 450 },
            { t: "world.", s: 500, e: 880, weak: false },
          ],
        },
      ],
    };
    expect(dictationSegmentsFrom(payload)).toEqual([
      {
        id: "s1",
        speaker: "Minh",
        text: "Hello world.",
        startMs: 100,
        endMs: 900,
        words: [
          { t: "Hello", s: 120, e: 450, weak: false },
          { t: "world.", s: 500, e: 880, weak: false },
        ],
      },
    ]);
  });
});

describe("gradeDictation — AC 1 (normalization & bidirectional contractions)", () => {
  it("accepts case/punctuation differences and bidirectional contractions", () => {
    const res = gradeDictation(items, sampleSegments, {
      d1: "i am going to check the client's reports",
      d2: "we finished and stopped early so we can't wait",
      d3: "don't forget the schedule!",
    });

    expect(res.score).toBe(100);
    expect(res.totalErrors).toBe(0);
    expect(res.byKind).toEqual({});
    expect(res.results[0].tokens[0]).toEqual({ status: "correct", text: "I'm", refIndex: 0 });
  });

  it("does not expand possessive 's", () => {
    const res = gradeDictation([items[0]], sampleSegments, {
      d1: "I'm going to check the client is reports",
    });

    expect(res.score).toBeLessThan(100);
    expect(res.results[0].errors.length).toBeGreaterThan(0);
    expect(res.results[0].errors.some((e) => e.expected === "client's")).toBe(true);
  });

  it("handles half-matched contraction (I'm -> I) without crashing and preserves timestamp", () => {
    const res = gradeDictation([items[0]], sampleSegments, {
      d1: "I going to check the client's reports",
    });

    expect(res.results[0].errors).toHaveLength(1);
    const err = res.results[0].errors[0];
    expect(err.kind).toBe("missing-function-word");
    expect(err.expected).toBe("am");
    expect(err.refIndex).toBe(0);
    expect(err.startMs).toBe(1000); // max(1000, 1020 - 80)
    expect(err.endMs).toBe(1300); // min(4200, 1220 + 80)
  });
});

describe("gradeDictation — AC 2 (5 error kinds)", () => {
  it("classifies missing -s, -ed, and doubled-consonant -ed as missing-final-sound", () => {
    const res = gradeDictation([items[0], items[1]], sampleSegments, {
      d1: "I'm going to check the client's report",
      d2: "We finish and stop early so we cannot wait",
    });

    expect(res.results[0].errors).toHaveLength(1);
    expect(res.results[0].errors[0].kind).toBe("missing-final-sound");
    expect(res.results[0].errors[0].expected).toBe("reports");
    expect(res.results[0].errors[0].actual).toBe("report");

    expect(res.results[1].errors).toHaveLength(2);
    expect(res.results[1].errors[0].kind).toBe("missing-final-sound");
    expect(res.results[1].errors[0].expected).toBe("finished");
    expect(res.results[1].errors[0].actual).toBe("finish");
    expect(res.results[1].errors[1].kind).toBe("missing-final-sound");
    expect(res.results[1].errors[1].expected).toBe("stopped");
    expect(res.results[1].errors[1].actual).toBe("stop");
    expect(res.byKind["missing-final-sound"]).toBe(3);
  });

  it("classifies missing function word, missing content word, wrong word, and extra word", () => {
    const res = gradeDictation([items[0]], sampleSegments, {
      d1: "I'm going check really the client's budget",
    });

    const kinds = res.results[0].errors.map((e) => e.kind);
    expect(kinds).toContain("missing-function-word"); // "to"
    expect(kinds).toContain("extra-word"); // "really"
    expect(kinds).toContain("wrong-word"); // "budget" vs "reports"

    const missingNoun = gradeDictation([items[2]], sampleSegments, {
      d3: "Do not forget the",
    });
    expect(missingNoun.results[0].errors).toHaveLength(1);
    expect(missingNoun.results[0].errors[0].kind).toBe("missing-word");
    expect(missingNoun.results[0].errors[0].expected).toBe("schedule");
  });
});

describe("gradeDictation — AC 3 (scoring & edge cases)", () => {
  it("penalizes extra words via max(ref, input) and averages sentence scores", () => {
    const res = gradeDictation([items[2]], sampleSegments, {
      d3: "Do not forget the very important schedule",
    });
    // 5 ref units, 7 hyp units, 5 matched -> 5/7 * 100 = 71.43
    expect(res.results[0].correctCount).toBe(5);
    expect(res.results[0].totalRefWords).toBe(5);
    expect(res.results[0].totalInputWords).toBe(7);
    expect(res.results[0].score).toBe(71.43);
    expect(res.score).toBe(71.43);
  });

  it("returns 0 score and marks all words missing when input is empty", () => {
    const res = gradeDictation([items[2]], sampleSegments, { d3: "   " });
    expect(res.score).toBe(0);
    expect(res.results[0].correctCount).toBe(0);
    expect(res.results[0].errors).toHaveLength(5);
    expect(res.results[0].tokens.every((t) => t.status === "missing")).toBe(true);
  });

  it("falls back to segment text when segment.words is empty", () => {
    const noWordsSeg: DictationSegment = {
      id: "s9",
      text: "Check the plan.",
      startMs: 200,
      endMs: 1400,
      words: [],
    };
    const res = gradeDictation([{ id: "d1", segmentId: "s9" }], [noWordsSeg], {
      d1: "Check plan",
    });
    expect(res.results[0].errors).toHaveLength(1);
    expect(res.results[0].errors[0].startMs).toBe(200);
    expect(res.results[0].errors[0].endMs).toBe(1400);
  });
});

describe("gradeDictation — AC 4 (audio ranges)", () => {
  it("computes padded clamped audio range for missing/wrong errors", () => {
    const res = gradeDictation([items[0]], sampleSegments, {
      d1: "I'm going check the client's reports",
    });
    const err = res.results[0].errors[0]; // "to" s=1620, e=1750
    expect(err.startMs).toBe(1540);
    expect(err.endMs).toBe(1830);
  });

  it("computes >= 350ms clamped audio range between adjacent words for extra-word", () => {
    const res = gradeDictation([items[0]], sampleSegments, {
      d1: "I'm going to quickly check the client's reports",
    });
    const extra = res.results[0].errors[0];
    expect(extra.kind).toBe("extra-word");
    expect(extra.refIndex).toBeNull();
    expect(extra.endMs - extra.startMs).toBeGreaterThanOrEqual(350);
    expect(extra.startMs).toBeGreaterThanOrEqual(sampleSegments[0].startMs);
    expect(extra.endMs).toBeLessThanOrEqual(sampleSegments[0].endMs);
  });
});

describe("parseDictationAttemptBody", () => {
  it("parses valid dictation attempt payload", () => {
    const body = parseDictationAttemptBody(
      JSON.stringify({
        type: "dictation",
        slug: "weekly-sync",
        version: 2,
        answers: { d1: "Hello world", d2: "" },
      }),
    );
    expect(body).toEqual({
      type: "dictation",
      slug: "weekly-sync",
      version: 2,
      answers: { d1: "Hello world", d2: "" },
    });
  });

  it("rejects extra keys (e.g. spoofed score), long inputs, control chars, invalid IDs", () => {
    expect(
      parseDictationAttemptBody(
        JSON.stringify({
          type: "dictation",
          slug: "weekly-sync",
          version: 1,
          score: 100,
          answers: { d1: "Hello" },
        }),
      ),
    ).toBeNull();

    expect(
      parseDictationAttemptBody(
        JSON.stringify({
          type: "dictation",
          slug: "weekly-sync",
          version: 1,
          answers: { d1: "a".repeat(401) },
        }),
      ),
    ).toBeNull();

    expect(
      parseDictationAttemptBody(
        JSON.stringify({
          type: "dictation",
          slug: "weekly-sync",
          version: 1,
          answers: { d1: "bad\u0000char" },
        }),
      ),
    ).toBeNull();

    expect(
      parseDictationAttemptBody(
        JSON.stringify({
          type: "dictation",
          slug: "weekly-sync",
          version: 1,
          answers: { q1: "wrong id prefix" },
        }),
      ),
    ).toBeNull();

    expect(
      parseDictationAttemptBody(
        JSON.stringify({
          type: "dictation",
          slug: "weekly-sync",
          version: 1,
          answers: {},
        }),
      ),
    ).toBeNull();
  });
});
