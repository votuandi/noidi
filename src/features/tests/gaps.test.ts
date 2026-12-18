import { describe, expect, it } from "vitest";
import {
  buildSegmentRuns,
  damerauLevenshtein,
  fullGapsFrom,
  gapErrorGroup,
  gradeGaps,
  isNearMatch,
  normalizeGapText,
  parseGapAttemptBody,
  publicGapsFrom,
  type GapFullItem,
} from "./gaps";

const SAMPLE_PAYLOAD = {
  tests: {
    gaps: [
      {
        id: "g1",
        segmentId: "s1",
        wordStart: 2,
        wordCount: 1,
        kind: "final-ed",
        answers: ["finished", "completed"],
      },
      {
        id: "g2",
        segmentId: "s2",
        wordStart: 1,
        wordCount: 1,
        kind: "final-s",
        answers: ["projects"],
      },
      {
        id: "g3",
        segmentId: "s2",
        wordStart: 4,
        wordCount: 2,
        kind: "weak-form",
        answers: ["want to", "wanna"],
      },
      {
        id: "g4",
        segmentId: "s3",
        wordStart: 0,
        wordCount: 2,
        kind: "linking",
        answers: ["check out"],
      },
      {
        id: "g5",
        segmentId: "s3",
        wordStart: 3,
        wordCount: 1,
        kind: "number",
        answers: ["fifteen", "15"],
      },
      {
        id: "g6",
        segmentId: "s4",
        wordStart: 1,
        wordCount: 1,
        kind: "proper-noun",
        answers: ["Singapore"],
      },
    ],
  },
};

describe("publicGapsFrom & fullGapsFrom", () => {
  it("strips answers and kind from public gaps", () => {
    const pub = publicGapsFrom(SAMPLE_PAYLOAD);
    expect(pub).toHaveLength(6);
    for (const g of pub) {
      expect(Object.keys(g).sort()).toEqual(["id", "segmentId", "wordCount", "wordStart"]);
      expect("answers" in g).toBe(false);
      expect("kind" in g).toBe(false);
    }
  });

  it("extracts valid full gaps and ignores malformed entries", () => {
    const full = fullGapsFrom({
      tests: {
        gaps: [
          ...SAMPLE_PAYLOAD.tests.gaps,
          { id: "bad", segmentId: "s1", wordStart: 0, wordCount: 1, kind: "final-s", answers: ["ok"] },
          { id: "g7", segmentId: "s1", wordStart: -1, wordCount: 1, kind: "final-s", answers: ["ok"] },
          { id: "g8", segmentId: "s1", wordStart: 0, wordCount: 5, kind: "final-s", answers: ["ok"] },
          { id: "g9", segmentId: "s1", wordStart: 0, wordCount: 1, kind: "unknown", answers: ["ok"] },
          { id: "g10", segmentId: "s1", wordStart: 0, wordCount: 1, kind: "final-s", answers: ["  "] },
        ],
      },
    });
    expect(full).toHaveLength(6);
    expect(fullGapsFrom(null)).toEqual([]);
    expect(fullGapsFrom({})).toEqual([]);
  });
});

describe("normalizeGapText", () => {
  it("lowercases, converts curly apostrophes, strips punctuation, and collapses spaces", () => {
    expect(normalizeGapText("  Hello,   World! ")).toBe("hello world");
    expect(normalizeGapText("It’s twenty-one.")).toBe("it's twenty-one");
    expect(normalizeGapText("“Singapore?” — yes.")).toBe("singapore yes");
    expect(normalizeGapText("... , ! ?")).toBe("");
  });
});

describe("damerauLevenshtein & isNearMatch", () => {
  it("computes edit distance including adjacent transpositions", () => {
    expect(damerauLevenshtein("projects", "projcts")).toBe(1);
    expect(damerauLevenshtein("projects", "projeects")).toBe(1);
    expect(damerauLevenshtein("projects", "projexts")).toBe(1);
    expect(damerauLevenshtein("projects", "proejcts")).toBe(1);
    expect(damerauLevenshtein("projects", "proje")).toBe(3);
  });

  it("rejects words with 5 or fewer letters even when distance is 1", () => {
    expect(isNearMatch("tset", "test", "weak-form")).toBe(false);
    expect(isNearMatch("houre", "house", "linking")).toBe(false);
  });

  it("accepts distance 1 for words with more than 5 letters", () => {
    expect(isNearMatch("singapre", "singapore", "proper-noun")).toBe(true);
    expect(isNearMatch("singpaore", "singapore", "proper-noun")).toBe(true);
    expect(isNearMatch("projcts", "projects", "final-s")).toBe(true);
    expect(isNearMatch("check outt", "check out", "linking")).toBe(false); // "out" has 3 letters
    expect(isNearMatch("check singapre", "check singapore", "proper-noun")).toBe(true);
  });

  it("blocks missing or extra final -s/-es for final-s and -d/-ed for final-ed", () => {
    expect(isNearMatch("project", "projects", "final-s")).toBe(false);
    expect(isNearMatch("projects", "project", "final-s")).toBe(false);
    expect(isNearMatch("decided", "decide", "final-ed")).toBe(false);
    expect(isNearMatch("decide", "decided", "final-ed")).toBe(false);
    expect(isNearMatch("finish", "finished", "final-ed")).toBe(false);
    // Middle typo on final-s/final-ed still counts as near
    expect(isNearMatch("finised", "finished", "final-ed")).toBe(true);
    expect(isNearMatch("projcts", "projects", "final-s")).toBe(true);
  });
});

describe("gapErrorGroup & gradeGaps", () => {
  it("maps all 6 kinds to 4 error groups", () => {
    expect(gapErrorGroup("final-s")).toBe("final-sound");
    expect(gapErrorGroup("final-ed")).toBe("final-sound");
    expect(gapErrorGroup("weak-form")).toBe("weak-form");
    expect(gapErrorGroup("linking")).toBe("linking");
    expect(gapErrorGroup("number")).toBe("number-name");
    expect(gapErrorGroup("proper-noun")).toBe("number-name");
  });

  it("grades exact, alternate, near, and wrong answers and computes score & byGroup", () => {
    const gaps = fullGapsFrom(SAMPLE_PAYLOAD);
    const graded = gradeGaps(gaps, {
      g1: "  Completed! ", // alternate answer -> correct
      g2: "project", // final-s missing -s -> wrong
      g3: "wanna", // alternate answer -> correct
      g4: "check in", // wrong
      g5: "15.", // alternate answer with punct -> correct
      g6: "Singapre", // 1-char typo on 9-letter word -> near (counts as 1 point)
    });

    expect(graded.correctCount).toBe(3);
    expect(graded.nearCount).toBe(1);
    expect(graded.wrongCount).toBe(2);
    expect(graded.totalCount).toBe(6);
    expect(graded.score).toBe(66.67);

    expect(graded.byGroup).toEqual({
      "final-sound": { correct: 1, near: 0, wrong: 1, total: 2, accuracy: 50 },
      "weak-form": { correct: 1, near: 0, wrong: 0, total: 1, accuracy: 100 },
      linking: { correct: 0, near: 0, wrong: 1, total: 1, accuracy: 0 },
      "number-name": { correct: 1, near: 1, wrong: 0, total: 2, accuracy: 100 },
    });

    expect(graded.results[0]).toMatchObject({
      id: "g1",
      status: "correct",
      canonicalAnswer: "finished",
      acceptedAnswers: ["finished", "completed"],
    });
    expect(graded.results[5]).toMatchObject({
      id: "g6",
      status: "near",
      group: "number-name",
      canonicalAnswer: "Singapore",
    });
  });

  it("omits empty error groups from byGroup", () => {
    const gaps: GapFullItem[] = [
      { id: "g1", segmentId: "s1", wordStart: 0, wordCount: 1, kind: "linking", answers: ["check out"] },
    ];
    const graded = gradeGaps(gaps, { g1: "check out" });
    expect(Object.keys(graded.byGroup)).toEqual(["linking"]);
    expect(graded.score).toBe(100);
  });
});

describe("buildSegmentRuns", () => {
  it("splits text and gaps while peeling leading and trailing punctuation", () => {
    const words = ['"Yesterday', "I", "finished", "the", 'flow."'];
    const runs = buildSegmentRuns(words, [
      { id: "g1", segmentId: "s1", wordStart: 0, wordCount: 1 },
      { id: "g2", segmentId: "s1", wordStart: 4, wordCount: 1 },
    ]);
    expect(runs).toEqual([
      {
        type: "gap",
        gap: { id: "g1", segmentId: "s1", wordStart: 0, wordCount: 1 },
        leadingPunct: '"',
        trailingPunct: "",
      },
      { type: "text", text: "I finished the" },
      {
        type: "gap",
        gap: { id: "g2", segmentId: "s1", wordStart: 4, wordCount: 1 },
        leadingPunct: "",
        trailingPunct: '."',
      },
    ]);
  });

  it("clamps out-of-bounds gaps and skips overlapping gaps without crashing", () => {
    const words = ["We", "deliver", "Friday."];
    const runs = buildSegmentRuns(words, [
      { id: "g2", segmentId: "s1", wordStart: 1, wordCount: 1 },
      { id: "g1", segmentId: "s1", wordStart: 0, wordCount: 2 },
      { id: "g3", segmentId: "s1", wordStart: 2, wordCount: 4 },
      { id: "g4", segmentId: "s1", wordStart: 99, wordCount: 1 },
    ]);
    expect(runs).toEqual([
      {
        type: "gap",
        gap: { id: "g1", segmentId: "s1", wordStart: 0, wordCount: 2 },
        leadingPunct: "",
        trailingPunct: "",
      },
      {
        type: "gap",
        gap: { id: "g3", segmentId: "s1", wordStart: 2, wordCount: 4 },
        leadingPunct: "",
        trailingPunct: ".",
      },
    ]);
  });
});

describe("parseGapAttemptBody", () => {
  const valid = {
    type: "gap",
    slug: "standup-delay-b1",
    version: 1,
    answers: { g1: "finished", g2: "" },
  };

  it("accepts a valid request body including empty string answers", () => {
    expect(parseGapAttemptBody(JSON.stringify(valid))).toEqual(valid);
  });

  it("rejects extra fields such as score or practiceMode", () => {
    expect(parseGapAttemptBody(JSON.stringify({ ...valid, score: 100 }))).toBeNull();
    expect(parseGapAttemptBody(JSON.stringify({ ...valid, practiceMode: false }))).toBeNull();
  });

  it("rejects bad gap ids, non-string answers, or strings over 120 chars", () => {
    expect(parseGapAttemptBody(JSON.stringify({ ...valid, answers: { q1: "ok" } }))).toBeNull();
    expect(parseGapAttemptBody(JSON.stringify({ ...valid, answers: { g0: "ok" } }))).toBeNull();
    expect(parseGapAttemptBody(JSON.stringify({ ...valid, answers: { g1: 123 } }))).toBeNull();
    expect(
      parseGapAttemptBody(JSON.stringify({ ...valid, answers: { g1: "a".repeat(121) } })),
    ).toBeNull();
    expect(
      parseGapAttemptBody(JSON.stringify({ ...valid, answers: { g1: "abc\u0000def" } })),
    ).toBeNull();
    expect(
      parseGapAttemptBody(JSON.stringify({ ...valid, answers: { g1: "abc\u001fdef" } })),
    ).toBeNull();
  });

  it("rejects bad slug, empty answers, or invalid JSON", () => {
    expect(parseGapAttemptBody(JSON.stringify({ ...valid, slug: "../bad" }))).toBeNull();
    expect(parseGapAttemptBody(JSON.stringify({ ...valid, answers: {} }))).toBeNull();
    expect(parseGapAttemptBody("{")).toBeNull();
    expect(parseGapAttemptBody("[]")).toBeNull();
  });
});
